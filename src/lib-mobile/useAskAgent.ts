// SSE-Wrapper um /api/ask. Konsumiert das AgentEvent-Stream und liefert
// React-State (fragments, relevantIds, loading, error). Ein bereits
// laufender Stream wird beim naechsten ask()-Aufruf via AbortController
// gestoppt, damit nicht zwei parallele Antworten den State ueberschreiben.

import { useCallback, useEffect, useRef, useState } from "react";
import type { Fragment } from "../lib/types";
import { getProviderFromUrl, getModelFromUrl } from "./provider";

export type AgentEvent =
  | { kind: "tool_call"; name: string; args: string }
  | { kind: "tool_result"; name: string; preview: string }
  | { kind: "fragment"; fragment: Fragment }
  | { kind: "relevant"; ids: string[]; scores?: Record<string, number> }
  | { kind: "question"; questions: Array<{ question: string; options: string[] }> }
  | { kind: "error"; name?: string; message: string }
  | {
      kind: "stop";
      stopReason: string;
      toolCallCount: number;
      fragmentCount: number;
    };

type Location = { name: string; ars: string };

function mergeArr(a?: string[], b?: string[]): string[] | undefined {
  const s = new Set<string>();
  for (const x of a ?? []) s.add(x);
  for (const x of b ?? []) s.add(x);
  return s.size > 0 ? [...s] : undefined;
}

function mergeFragment(list: Fragment[], incoming: Fragment): Fragment[] {
  const idx = list.findIndex((f) => f.type === incoming.type && f.id === incoming.id);
  if (idx === -1) return [...list, incoming];
  const prev = list[idx];
  // Spaeter eingehender Fragment-Stand ueberschreibt raw (Detail-Fetch
  // gewinnt ueber Search-Hit), Relations werden vereinigt.
  const merged: Fragment = {
    ...incoming,
    relations: {
      services: mergeArr(prev.relations?.services, incoming.relations?.services),
      organisations: mergeArr(
        prev.relations?.organisations,
        incoming.relations?.organisations,
      ),
      onlineServices: mergeArr(
        prev.relations?.onlineServices,
        incoming.relations?.onlineServices,
      ),
      personalMatters: mergeArr(
        prev.relations?.personalMatters,
        incoming.relations?.personalMatters,
      ),
      contacts: mergeArr(prev.relations?.contacts, incoming.relations?.contacts),
      forms: mergeArr(prev.relations?.forms, incoming.relations?.forms),
    },
  };
  const copy = list.slice();
  copy[idx] = merged;
  return copy;
}

export type AskState = {
  fragments: Fragment[];
  relevantIds: Set<string>;
  /** Map Leistungs-ID -> Score 1-5 (vom LLM in markRelevant gesetzt). */
  relevantScores: Map<string, number>;
  loading: boolean;
  error: string;
  ask: (
    query: string,
    location: Location,
    opts?: {
      mode?: "initial" | "refine";
      previousFragmentIds?: string[];
    },
  ) => Promise<void>;
  reset: () => void;
};

export function useAskAgent(): AskState {
  const [fragments, setFragments] = useState<Fragment[]>([]);
  const [relevantIds, setRelevantIds] = useState<Set<string>>(() => new Set());
  const [relevantScores, setRelevantScores] = useState<Map<string, number>>(() => new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  // Beim Unmount laufenden Stream abbrechen.
  useEffect(() => () => abortRef.current?.abort(), []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setFragments([]);
    setRelevantIds(new Set());
    setRelevantScores(new Map());
    setError("");
  }, []);

  const ask = useCallback(
    async (
      query: string,
      location: Location,
      opts: { mode?: "initial" | "refine"; previousFragmentIds?: string[] } = {},
    ) => {
      const mode = opts.mode ?? "initial";
      // Vorigen Stream stoppen, falls einer laeuft.
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      setLoading(true);
      setError("");
      if (mode === "initial") {
        setFragments([]);
        setRelevantIds(new Set());
        setRelevantScores(new Map());
      }
      try {
        const res = await fetch("/api/ask", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            query,
            location,
            mode,
            previousFragmentIds: opts.previousFragmentIds ?? [],
            provider: getProviderFromUrl(),
            model: getModelFromUrl(),
          }),
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let lineEnd: number;
          while ((lineEnd = buf.indexOf("\n\n")) !== -1) {
            const chunk = buf.slice(0, lineEnd);
            buf = buf.slice(lineEnd + 2);
            const m = chunk.match(/^data:\s?(.*)$/s);
            if (!m) continue;
            const payload = m[1];
            if (payload === "[DONE]") break;
            try {
              const ev = JSON.parse(payload) as AgentEvent;
              if (ev.kind === "fragment") {
                setFragments((fs) => mergeFragment(fs, ev.fragment));
              } else if (ev.kind === "relevant") {
                setRelevantIds((prev) => {
                  const next = new Set(prev);
                  for (const id of ev.ids) next.add(id);
                  return next;
                });
                if (ev.scores) {
                  setRelevantScores((prev) => {
                    const next = new Map(prev);
                    for (const [id, s] of Object.entries(ev.scores!)) next.set(id, s);
                    return next;
                  });
                }
              } else if (ev.kind === "error") {
                setError(ev.message);
              }
            } catch {
              /* malformed chunk */
            }
          }
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setError((err as Error).message);
      } finally {
        // Nur Loading zuruecksetzen, wenn dieser Stream nicht abgeloest wurde.
        if (abortRef.current === ctrl) setLoading(false);
      }
    },
    [],
  );

  return { fragments, relevantIds, relevantScores, loading, error, ask, reset };
}
