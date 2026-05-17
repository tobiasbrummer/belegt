// Explain-Agent: Grounded Generator mit deterministischer Zitats-Validierung.
// 1. Chunks → LLM. 2. Output parsen. 3. Jeder Satz muss mind. 1 valid [ref:id] haben.
// 4. Unbelegte → 1× Retry mit Hinweis. 5. Nach Retry: Unbelegte verwerfen.

import { chat, flattenContent, type Message, type Provider, type ReasoningOption } from "../lib/mistral";
import type { Chunk } from "./chunks";
import { chunksToPrompt } from "./chunks";

export type ExplainSegment = {
  text: string;           // Satz ohne Refs
  refs: string[];         // gültige Chunk-IDs, die im Satz zitiert wurden
  valid: boolean;         // hat mind. ein valides Ref
};

export type ExplainResult = {
  segments: ExplainSegment[];
  droppedSentences: string[];   // Saetze, die auch nach Retry unbelegt waren
};

const SYSTEM_PROMPT = `Du bist ein Erklaerungs-Schreiber fuer Verwaltungsleistungen.

Du bekommst eine Liste nummerierter Fakten in der Form:
  [id] Fakttext

Deine Aufgabe: Fasse diese Fakten in einer **einfachen, verstaendlichen Anleitung** fuer einen Buerger zusammen, der sich mit dem Thema nicht auskennt. Die Fakten sind haeufig Amtssprache — uebersetze sie in Alltagssprache.

STIL:
- Du-Form, respektvoll, geduldig.
- Kurze, klare Saetze. Komprimiere, wo moeglich.
- PARAPHRASIERE in eigenen Worten — keine wortwoertlichen Uebernahmen aus dem Amtstext.
- Ersetze Fachbegriffe durch Alltagsbegriffe (z.B. "Wohnfoerderkonto" bleibt, aber "beruflich bedingte Abwesenheit" wird "wenn du aus beruflichen Gruenden laenger weg bist").
- Keine leeren Floskeln, keine Meta-Kommentare.

ZITIER-REGEL (kritisch):
- Jeder Satz mit einer sachlichen Aussage MUSS mindestens einen [ref:id] enthalten, der auf den Fakt verweist, aus dem die Aussage stammt.
- IDs exakt aus der Liste uebernehmen, keine Aenderungen.
- Paraphrasieren ist ausdruecklich erwuenscht — solange du keinen Fakt einfuehrst, der nicht in einem der Chunks gedeckt ist.
- Wenn mehrere Fakten in einem Satz kombiniert werden, setze mehrere Refs: [ref:id1][ref:id2].
- Allgemeine Ueberleitungssaetze ("Hier ist was du brauchst:") duerfen ohne Ref sein — sparsam.
- Erfinde NIE Details, Zahlen, Fristen, Namen oder Prozesse, die nicht in einem Chunk stehen.

Struktur: 3-6 kurze Absaetze, Bullet-Listen willkommen.
Laenge: max. ~180 Woerter.
`;

const REF_RE = /\[ref:([A-Za-z0-9._-]+)\]/g;

// Naiver Satz-Splitter fuer den Output — gleich wie im Chunker.
function splitOutputSentences(text: string): string[] {
  const lines = text.split(/\n+/);
  const sentences: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Bullet-Lines (starten mit - oder *) behandeln wir als 1 "Satz" pro Bullet.
    if (/^[-*]\s+/.test(trimmed)) {
      sentences.push(trimmed);
      continue;
    }
    // Heading-ish lines (kurz, enden ohne Satzzeichen) als eigener Eintrag.
    if (trimmed.length < 80 && !/[.!?:]$/.test(trimmed) && /^[A-ZÄÖÜ]/.test(trimmed)) {
      sentences.push(trimmed);
      continue;
    }
    const parts = trimmed.split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ0-9])/u).filter((s) => s.trim());
    sentences.push(...parts);
  }
  return sentences;
}

function validateSentence(
  sentence: string,
  chunkIds: Set<string>,
): { valid: boolean; refs: string[]; cleanText: string; invalidRefs: string[] } {
  const refs: string[] = [];
  const invalidRefs: string[] = [];
  for (const m of sentence.matchAll(REF_RE)) {
    const id = m[1];
    if (chunkIds.has(id)) refs.push(id);
    else invalidRefs.push(id);
  }
  const cleanText = sentence.replace(REF_RE, "").replace(/\s+/g, " ").trim();
  // Ueberleitungssaetze / Listen-Header ohne Ref akzeptieren wir, wenn sie
  // kurz sind und keine sachliche Behauptung enthalten (heuristisch: kein Punkt
  // oder kurz + endet mit ":"). Alles andere braucht einen Ref.
  const looksTransitional =
    /^(Hier ist|So geht|Folgendes|Das Wichtigste)/i.test(cleanText) ||
    /:$/.test(cleanText);
  const valid = refs.length > 0 || looksTransitional;
  return { valid, refs, cleanText, invalidRefs };
}

async function callLLM(
  chunks: Chunk[],
  opts: { model?: string; provider?: Provider; reasoning?: ReasoningOption },
  retryHint?: string,
): Promise<string> {
  const messages: Message[] = [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content:
        `Fakten:\n${chunksToPrompt(chunks)}\n\n` +
        (retryHint ? `ACHTUNG Korrektur: ${retryHint}\n\n` : "") +
        `Schreibe jetzt die Anleitung.`,
    },
  ];
  const resp = await chat(
    {
      model: opts.model ?? "qwen/qwen3.5-35b-a3b",
      messages,
      temperature: 0.3,
      reasoning: opts.reasoning ?? { enabled: false },
    },
    opts.provider ?? "openrouter",
  );
  return flattenContent(resp.choices[0].message.content);
}

export async function explain(
  chunks: Chunk[],
  opts: { model?: string; provider?: Provider; reasoning?: ReasoningOption } = {},
): Promise<ExplainResult> {
  if (chunks.length === 0) {
    return { segments: [], droppedSentences: [] };
  }
  const chunkIds = new Set(chunks.map((c) => c.id));

  // Erster Versuch
  let raw = await callLLM(chunks, opts);
  let sentences = splitOutputSentences(raw);
  let validated = sentences.map((s) => ({ ...validateSentence(s, chunkIds), raw: s }));

  const unbelegteAnzahl = validated.filter((v) => !v.valid).length;
  if (unbelegteAnzahl > 0) {
    // Retry mit konkretem Hinweis, welche Saetze unbelegt sind.
    const unbelegteBeispiele = validated
      .filter((v) => !v.valid)
      .slice(0, 5)
      .map((v) => `- "${v.cleanText.slice(0, 120)}"`)
      .join("\n");
    const hint = `Die folgenden Saetze waren ohne [ref:...]-Zitat. Schreibe sie neu MIT Ref (aus den gegebenen Fakten), oder lass sie weg:\n${unbelegteBeispiele}`;
    try {
      raw = await callLLM(chunks, opts, hint);
      sentences = splitOutputSentences(raw);
      validated = sentences.map((s) => ({ ...validateSentence(s, chunkIds), raw: s }));
    } catch {
      // Retry gescheitert — mit erstem Ergebnis weitermachen, unbelegte verwerfen.
    }
  }

  const segments: ExplainSegment[] = [];
  const droppedSentences: string[] = [];
  for (const v of validated) {
    if (v.valid) {
      segments.push({ text: v.cleanText, refs: v.refs, valid: true });
    } else {
      droppedSentences.push(v.cleanText);
    }
  }

  return { segments, droppedSentences };
}
