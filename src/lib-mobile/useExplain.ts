// SSE-Wrapper um /api/explain. Streamt validierte Segmente + Chunks und
// cached pro Leistung-ID, damit das Re-Rendern beim Auf-/Zuklappen der
// Detail-View nichts neu generiert.

import { useEffect, useRef, useState } from "react";
import type { Fragment, Leistung } from "../lib/types";
import type { Chunk } from "../lib-explain/chunks";
import { getProviderFromUrl, getModelFromUrl } from "./provider";

export type Segment = { text: string; refs: string[] };

type ExplainEvent =
  | { kind: "chunks"; chunks: Chunk[] }
  | { kind: "segment"; text: string; refs: string[] }
  | { kind: "dropped"; count: number; samples: string[] }
  | { kind: "error"; message: string }
  | { kind: "done"; segments: number };

type Cached = { segments: Segment[]; chunks: Chunk[]; status: "done" | "error"; errorMsg?: string };
const cache = new Map<string, Cached>();

export type ExplainState = {
  chunks: Chunk[];
  segments: Segment[];
  status: "idle" | "loading" | "done" | "error";
  error: string;
};

export function useExplain(
  leistung: Fragment<Leistung> | null,
  allFragments: Fragment[],
): ExplainState {
  const [chunks, setChunks] = useState<Chunk[]>([]);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!leistung) {
      setStatus("idle");
      setChunks([]);
      setSegments([]);
      setError("");
      return;
    }
    const cached = cache.get(leistung.id);
    if (cached && cached.status === "done") {
      setSegments(cached.segments);
      setChunks(cached.chunks);
      setStatus("done");
      setError("");
      return;
    }
    if (cached && cached.status === "error") {
      setSegments([]);
      setChunks([]);
      setStatus("error");
      setError(cached.errorMsg ?? "");
      return;
    }

    const debounce = window.setTimeout(() => {
      void run();
    }, 250);
    return () => {
      window.clearTimeout(debounce);
      if (abortRef.current) abortRef.current.abort();
    };

    async function run() {
      setStatus("loading");
      setSegments([]);
      setChunks([]);
      setError("");
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const localSegments: Segment[] = [];
      let localChunks: Chunk[] = [];
      try {
        const res = await fetch("/api/explain", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            leistung,
            allFragments,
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
          let end: number;
          while ((end = buf.indexOf("\n\n")) !== -1) {
            const ch = buf.slice(0, end);
            buf = buf.slice(end + 2);
            const m = ch.match(/^data:\s?(.*)$/s);
            if (!m) continue;
            if (m[1] === "[DONE]") break;
            const ev = JSON.parse(m[1]) as ExplainEvent;
            if (ev.kind === "chunks") {
              localChunks = ev.chunks;
              setChunks(ev.chunks);
            } else if (ev.kind === "segment") {
              localSegments.push({ text: ev.text, refs: ev.refs });
              setSegments((s) => [...s, { text: ev.text, refs: ev.refs }]);
            } else if (ev.kind === "error") {
              throw new Error(ev.message);
            }
          }
        }
        cache.set(leistung!.id, {
          segments: localSegments,
          chunks: localChunks,
          status: "done",
        });
        setStatus("done");
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        const msg = (err as Error).message;
        setError(msg);
        setStatus("error");
        cache.set(leistung!.id, {
          segments: [],
          chunks: [],
          status: "error",
          errorMsg: msg,
        });
      }
    }
  }, [leistung?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return { chunks, segments, status, error };
}
