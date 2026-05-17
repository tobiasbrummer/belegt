// Wenn der Agent waehrend der Suche keine `expandLebenslage` aufgerufen
// hat, fehlt die Lebenslagen-Karte ueber der Trefferliste. Dieser Hook
// schliesst die Luecke deterministisch:
// 1. Sammelt alle personalMatters-Code-IDs aus den Leistungen.
// 2. Nimmt die haeufigste (LLM hat die Leistungen ja schon thematisch passend ausgewaehlt).
// 3. Holt den Lebenslagen-Knoten via /api/lebenslage nach.
// 4. Cached pro ARS+Code.
//
// Der Hook bleibt still wenn der Agent von sich aus eine Lebenslage
// emittiert hat — dann gewinnt die echte.

import { useEffect, useState } from "react";
import type { Fragment, Lebenslage, Leistung } from "../lib/types";

const cache = new Map<string, Fragment<Lebenslage>>();

function topPersonalMatter(fragments: Fragment[]): string | null {
  const counts = new Map<string, number>();
  for (const f of fragments) {
    if (f.type !== "leistung") continue;
    for (const code of (f as Fragment<Leistung>).relations?.personalMatters ?? []) {
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
  }
  if (counts.size === 0) return null;
  let bestCode: string | null = null;
  let bestN = 0;
  for (const [code, n] of counts) {
    if (n > bestN) {
      bestN = n;
      bestCode = code;
    }
  }
  return bestCode;
}

export function useLebenslagenFallback(
  fragments: Fragment[],
  ars: string,
): Fragment<Lebenslage> | null {
  const [synth, setSynth] = useState<Fragment<Lebenslage> | null>(null);

  useEffect(() => {
    // Wenn echte Lebenslage da: Hook still.
    if (fragments.some((f) => f.type === "lebenslage")) {
      setSynth(null);
      return;
    }
    const code = topPersonalMatter(fragments);
    if (!code) {
      setSynth(null);
      return;
    }
    const key = `${ars}:${code}`;
    if (cache.has(key)) {
      setSynth(cache.get(key)!);
      return;
    }
    let aborted = false;
    fetch(`/api/lebenslage?ars=${encodeURIComponent(ars)}&code=${encodeURIComponent(code)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((node: Lebenslage | null) => {
        if (aborted || !node) return;
        const frag: Fragment<Lebenslage> = {
          type: "lebenslage",
          id: node.code,
          title: node.name,
          teaser: node.comment,
          relations: {},
          raw: node,
        };
        cache.set(key, frag);
        setSynth(frag);
      })
      .catch(() => {
        /* stumm — Lebenslagen-Box ist optional */
      });
    return () => {
      aborted = true;
    };
  }, [fragments, ars]);

  return synth;
}
