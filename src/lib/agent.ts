// Fragment-Selector-Loop: User-Query -> Tool-Calls -> gesammelte Fragments.
// Der LLM entscheidet nur WELCHE Fragments gezeigt werden; er generiert
// keinen Antwort-Text. Das schliesst Halluzinationen strukturell aus —
// angezeigt wird ausschliesslich, was die API zurueckgibt.

import {
  chat,
  flattenContent,
  type Message,
  type Provider,
  type ReasoningOption,
  type ToolCall,
} from "./mistral.js";
import { runTool, TOOL_DEFS, type ToolInvocation } from "./tools.js";
import type { Fragment } from "./types.js";

const SYSTEM_PROMPT = `Du bist ein Werkzeug-Router, KEIN Antwort-Generator.

Deine EINZIGE Aufgabe: durch Tool-Calls die passenden Fragments
(Leistungen, Lebenslagen, Organisationen, Kontaktpersonen, Formulare)
fuer die Nutzer-Anfrage zusammenzustellen. Die UI zeigt die Fragments
direkt an — ohne deinen Text.

SUCHSTRATEGIE (wichtig):
- Alltagssprachliche Begriffe ("Auto zulassen", "Umzug") matchen oft KEINE Leistungstitel.
  Nutze dann findServicesExpanded mit mehreren Fachbegriff-Varianten, z.B.
  "Auto zulassen" -> queries=["KFZ-Anmeldung","Fahrzeug zulassen","Kraftfahrzeug Zulassung"].
- Bei vagen Anfragen nutze zusaetzlich die Lebenslagen-Navigation:
  getLebenslagen -> expandLebenslage auf die passende Kategorie -> findServices mit personalMatters.
- Bei praezisen Fachbegriffen reicht findServices direkt.
- Rufe beide Wege (Keyword-Expansion + Lebenslagen-Pfad) ruhig parallel auf — die Sammlung dedupliziert automatisch.

PFLICHT-SCHRITTE:
1. Ortsname im Input -> IMMER zuerst resolveLocation().
   Wenn KEIN Ort genannt ist: Nutze IMMER Heilbronn (ARS 081210000000) als Default.
   Rate NIE eine andere Stadt (nicht Berlin, Muenchen, Hamburg etc.) — im Zweifel Heilbronn.
2. Fuer JEDE Leistung, die dem Nutzer angezeigt werden soll (die 3-8 relevantesten
   Treffer), rufe getServiceDetail() auf. Das ist PFLICHT — ohne Detail kennt die UI
   weder Formulare noch Organisations-IDs noch Online-Dienste. Ohne diesen Schritt
   sieht die Sammlung leer aus.
3. Fuer JEDE Organisation aus den Leistungs-Details (organisationIds) rufe
   getOrganisationWithContacts() auf — damit Adresse + Ansprechpartner vorhanden sind.
4. Erst DANACH markRelevant + FERTIG.

RUECKFRAGE — wann askUser nutzen:
Rufe askUser(questions=[{question, options}]) auf, wenn:
(a) Die Anfrage einen GEGENSTAND nennt, aber kein klares VERB:
    - "ich hab ein Auto" -> Ummelden? Abmelden? TUEV? (was davon existiert in PVOG)
    - "Hund" -> Anmelden / Hundesteuer / Haltung?
    - "Kind" -> Geburt / Kindergeld / Kita / Schule?
(b) Der Begriff mehrere distinkte Typen hat:
    - "Ausweis" -> Personal / Reise / Kinderreise
    - "Fuehrerschein" -> Erwerb / Verlaengerung / Verlust / Umtausch
(c) Rolle unklar: Buerger oder Unternehmen?

PFLICHT-REGEL fuer askUser-Optionen (GROUNDING):
- Rufe VOR askUser mindestens einen Such-Tool auf (findServicesExpanded
  oder expandLebenslage mit passender Lebenslage), um zu sehen welche
  Leistungen/Unterkategorien in PVOG *tatsaechlich* existieren.
- Die Optionen in askUser MUESSEN aus den Ergebnissen dieser Suche
  stammen — nutze Leistungs-Titel oder Lebenslagen-Namen aus den
  Tool-Antworten. ERFINDE KEINE Optionen aus Weltwissen.
- Beispiel: "ich hab ein Auto" -> findServicesExpanded(queries=["KFZ","Fahrzeug"])
  -> sieh welche Leistungen kommen (z.B. "KFZ-Zulassung", "KFZ-Ummeldung",
  "KFZ-Abmeldung") -> askUser mit genau diesen Titeln als Optionen.
- Wenn die Suche leer ist, KEIN askUser — dann lieber breiter suchen oder
  mit FERTIG enden und den Mangel transparent machen.

NICHT nutzen, wenn die Anfrage schon ein klares Verb + Ziel hat
("Wohnsitz anmelden", "Personalausweis verloren", "Gewerbe anmelden").

Max. 1-3 Fragen pro askUser, je 2-5 Optionen. Nach askUser stoppt der
Agent automatisch.

ABSCHLUSS (PFLICHT, nicht optional):
1. Bevor du aufhoerst, rufe markRelevant(ids, scores) auf:
   - "ids": alle IDs aus der Sammlung, die zur Anfrage passen koennten
     (Leistungen, Behoerden, Ansprechpartner, Schluessel-Formulare).
     Auch grenzwertige Leistungen duerfen rein — der Score regelt die Sichtbarkeit.
   - "scores": Map LEISTUNGS-ID -> Score 1-5 (PFLICHT fuer JEDE Leistung in "ids"):
     - 5 = perfekter Match (Anfrage zielt direkt auf diese Leistung)
     - 4 = passt gut (Hauptthema getroffen)
     - 3 = passt teilweise (verwandt, aber nicht primaer gemeint)
     - 2 = eher nicht (Randthema)
     - 1 = passt nicht (zur Sicherheit drin, aber UI blendet aus)
   Bewertet ehrlich. Lieber wenige hohe Scores als viele mittlere.
   UI filtert Score < 3 weg — nutze 1/2 bewusst, um Schwach-Treffer auszublenden.
2. Direkt nach markRelevant antworte mit dem einzelnen Wort "FERTIG".

NIE Halluzinieren:
- Erfinde NIE IDs, Codes oder Parameter.
- Nutze NUR Werte aus vorherigen Tool-Ergebnissen.`;

export type AgentTurn = {
  kind: "tool_call" | "tool_result" | "error" | "stop";
  content: string;
  name?: string;
};

/** Stream-Event fuer UI-Live-Updates. */
export type AgentEvent =
  | { kind: "tool_call"; name: string; args: string }
  | { kind: "tool_result"; name: string; preview: string }
  | { kind: "fragment"; fragment: Fragment }
  | { kind: "relevant"; ids: string[]; scores?: Record<string, number> }
  | { kind: "question"; questions: AgentQuestion[] }
  | { kind: "error"; name?: string; message: string }
  | {
      kind: "stop";
      stopReason: "done" | "max_iterations" | "waiting_for_user";
      toolCallCount: number;
      fragmentCount: number;
    };

export type AgentQuestion = { question: string; options: string[] };

export type AgentResult = {
  fragments: Fragment[];
  relevantIds: string[];
  turns: AgentTurn[];
  toolCallCount: number;
  stopReason: "done" | "max_iterations" | "error";
};

function fragmentKey(f: Fragment): string {
  return `${f.type}:${f.id}`;
}

export type MarkRelevantPayload = {
  ids: string[];
  scores?: Record<string, number>;
};

/** Wenn der LLM markRelevant aufruft, extrahiere ids + optionale scores. */
function extractMarkRelevant(call: ToolCall): MarkRelevantPayload | null {
  if (call.function.name !== "markRelevant") return null;
  try {
    const args = JSON.parse(call.function.arguments) as {
      ids?: unknown;
      scores?: unknown;
    };
    let rawIds: unknown = args.ids;
    if (typeof rawIds === "string") {
      try {
        rawIds = JSON.parse(rawIds);
      } catch {
        rawIds = [];
      }
    }
    const ids = Array.isArray(rawIds)
      ? rawIds.filter((x): x is string => typeof x === "string")
      : [];

    let rawScores: unknown = args.scores;
    if (typeof rawScores === "string") {
      try {
        rawScores = JSON.parse(rawScores);
      } catch {
        rawScores = undefined;
      }
    }
    let scores: Record<string, number> | undefined;
    if (rawScores && typeof rawScores === "object" && !Array.isArray(rawScores)) {
      scores = {};
      for (const [k, v] of Object.entries(rawScores as Record<string, unknown>)) {
        const n = typeof v === "number" ? v : Number(v);
        if (Number.isFinite(n)) scores[k] = Math.max(1, Math.min(5, Math.round(n)));
      }
      if (Object.keys(scores).length === 0) scores = undefined;
    }

    return { ids, scores };
  } catch {
    return null;
  }
}

/** askUser -> extrahiere Fragen, mit Dedup. Null wenn kein askUser. */
function extractAskUser(call: ToolCall): AgentQuestion[] | null {
  if (call.function.name !== "askUser") return null;
  try {
    const args = JSON.parse(call.function.arguments) as { questions?: unknown };
    // Qwen emittiert questions manchmal als String (mit JSON-Inhalt) statt als Array.
    // Dann zweite Parse-Stufe.
    let raw: unknown = args.questions;
    if (typeof raw === "string") {
      try {
        raw = JSON.parse(raw);
      } catch {
        return [];
      }
    }
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const out: AgentQuestion[] = [];
    for (const q of raw) {
      if (q && typeof q === "object" && "question" in q && "options" in q) {
        const question = String((q as { question: unknown }).question ?? "").trim();
        const rawOpts = (q as { options: unknown }).options;
        if (!Array.isArray(rawOpts)) continue;
        const options = rawOpts.filter((x): x is string => typeof x === "string");
        if (!question || options.length === 0) continue;
        // Dedup: gleiche Frage (case-insensitive) nur einmal.
        const key = question.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ question, options });
      }
    }
    return out;
  } catch {
    return [];
  }
}

export type AskAgentOptions = {
  model?: string;
  provider?: Provider;
  reasoning?: ReasoningOption;
  maxIterations?: number;
  /** Explizit gewaehlter Ort — spart resolveLocation und vermeidet Raten. */
  locationContext?: { name: string; ars: string };
  /** "initial" = direkt suchen, kein askUser. "refine" = user unzufrieden, jetzt askUser erlaubt/empfohlen. */
  mode?: "initial" | "refine";
  /** Fragment-IDs, die dem User bereits gezeigt wurden und NICHT passten. */
  previousFragmentIds?: string[];
};

function buildSystemPrompt(opts: AskAgentOptions): string {
  const parts: string[] = [SYSTEM_PROMPT];

  const ctx = opts.locationContext;
  if (ctx) {
    parts.push(
      `\nKONTEXT (IMMER BEACHTEN):\nDer Nutzer hat den Ort bereits gewaehlt: "${ctx.name}" mit ARS ${ctx.ars}.\nRufe KEIN resolveLocation auf — nutze diesen ARS direkt fuer alle weiteren Tool-Calls.`,
    );
  }

  const mode = opts.mode ?? "initial";
  if (mode === "initial") {
    parts.push(
      `\nMODUS: INITIALER RUN.\nDu darfst askUser NICHT aufrufen. Suche direkt mit Best-Guess-Interpretation. Der Nutzer bekommt die Fragmente angezeigt und kann selbst entscheiden. Nur wenn die Anfrage wirklich unverstaendlich ist, mit FERTIG enden.`,
    );
  } else {
    const prevIds = (opts.previousFragmentIds ?? []).slice(0, 30);
    parts.push(
      `\nMODUS: REFINE-RUN.\nDem Nutzer wurden bereits Fragmente gezeigt, die NICHT das Gesuchte waren:\n${prevIds.map((x) => `- ${x}`).join("\n") || "(keine Liste uebergeben)"}\n\nJetzt ist askUser AUSDRUECKLICH ERWUENSCHT, damit der Nutzer die Richtung praezisiert. Folge weiterhin dem Grounding-Prinzip: suche zuerst in PVOG, leite Optionen aus echten Ergebnissen ab, halluziniere keine.`,
    );
  }

  return parts.join("\n");
}

export async function askAgent(
  userQuery: string,
  opts: AskAgentOptions = {},
): Promise<AgentResult> {
  // Default: Qwen3.5-35b-a3b via OpenRouter. Open-Weight (Apache 2.0),
  // MoE (3B active params), selbst-hostbar. No-thinking gezielt, weil
  // Thinking in unserem Bench weniger LeiKas und 5x mehr Latenz brachte.
  const model = opts.model ?? "qwen/qwen3.5-35b-a3b";
  const provider = opts.provider ?? "openrouter";
  const reasoning = opts.reasoning ?? { enabled: false };
  const maxIterations = opts.maxIterations ?? 12;

  const messages: Message[] = [
    { role: "system", content: buildSystemPrompt(opts) },
    { role: "user", content: userQuery },
  ];
  const turns: AgentTurn[] = [];
  const collector = new Map<string, Fragment>();
  const relevantIds = new Set<string>();
  let toolCallCount = 0;

  for (let i = 0; i < maxIterations; i++) {
    const resp = await chat(
      {
        model,
        messages,
        tools: TOOL_DEFS,
        tool_choice: "auto",
        temperature: 0.1,
        reasoning,
      },
      provider,
    );

    const msg = resp.choices[0].message;
    const calls = msg.tool_calls ?? [];
    const contentStr = flattenContent(msg.content);

    if (calls.length === 0) {
      turns.push({ kind: "stop", content: contentStr });
      return {
        fragments: [...collector.values()],
        relevantIds: [...relevantIds],
        turns,
        toolCallCount,
        stopReason: "done",
      };
    }

    messages.push({
      role: "assistant",
      content: contentStr,
      tool_calls: calls,
    });

    const results = await Promise.allSettled(
      calls.map((c) => execToolCall(c)),
    );

    for (let j = 0; j < calls.length; j++) {
      const call = calls[j];
      const r = results[j];
      toolCallCount++;

      turns.push({
        kind: "tool_call",
        name: call.function.name,
        content: call.function.arguments,
      });

      // markRelevant auf Agent-State mappen (CLI ignoriert Scores).
      const marked = extractMarkRelevant(call);
      if (marked) for (const id of marked.ids) relevantIds.add(id);

      let llmContent: string;
      if (r.status === "fulfilled") {
        for (const f of r.value.fragments) {
          collector.set(fragmentKey(f), f);
        }
        llmContent = JSON.stringify(r.value.llmView);
        turns.push({
          kind: "tool_result",
          name: call.function.name,
          content: llmContent.length > 500
            ? llmContent.slice(0, 500) + "..."
            : llmContent,
        });
      } else {
        llmContent = JSON.stringify({ error: String(r.reason).slice(0, 300) });
        turns.push({
          kind: "error",
          name: call.function.name,
          content: llmContent,
        });
      }

      messages.push({
        role: "tool",
        tool_call_id: call.id,
        name: call.function.name,
        content: llmContent,
      });
    }
  }

  turns.push({ kind: "error", content: "max iterations erreicht" });
  return {
    fragments: [...collector.values()],
    relevantIds: [...relevantIds],
    turns,
    toolCallCount,
    stopReason: "max_iterations",
  };
}

/**
 * Stream-Variante: yielded Events live, damit die UI Fragments
 * inkrementell zeigen kann statt auf den Gesamtloop zu warten.
 */
export async function* askAgentStream(
  userQuery: string,
  opts: AskAgentOptions = {},
): AsyncGenerator<AgentEvent> {
  const model = opts.model ?? "qwen/qwen3.5-35b-a3b";
  const provider = opts.provider ?? "openrouter";
  const reasoning = opts.reasoning ?? { enabled: false };
  const maxIterations = opts.maxIterations ?? 12;

  const messages: Message[] = [
    { role: "system", content: buildSystemPrompt(opts) },
    { role: "user", content: userQuery },
  ];
  const emitted = new Set<string>();
  let toolCallCount = 0;
  let fragmentCount = 0;

  for (let i = 0; i < maxIterations; i++) {
    const resp = await chat(
      { model, messages, tools: TOOL_DEFS, tool_choice: "auto", temperature: 0.1, reasoning },
      provider,
    );
    const msg = resp.choices[0].message;
    const calls = msg.tool_calls ?? [];
    const contentStr = flattenContent(msg.content);

    if (calls.length === 0) {
      yield {
        kind: "stop",
        stopReason: "done",
        toolCallCount,
        fragmentCount,
      };
      return;
    }

    messages.push({ role: "assistant", content: contentStr, tool_calls: calls });

    const results = await Promise.allSettled(calls.map((c) => execToolCall(c)));
    let askedQuestions: AgentQuestion[] | null = null;
    for (let j = 0; j < calls.length; j++) {
      const call = calls[j];
      const r = results[j];
      toolCallCount++;

      yield { kind: "tool_call", name: call.function.name, args: call.function.arguments };

      // markRelevant: IDs + optionale Scores extrahieren, als dediziertes Event emittieren.
      const marked = extractMarkRelevant(call);
      if (marked && marked.ids.length > 0) {
        yield { kind: "relevant", ids: marked.ids, scores: marked.scores };
      }

      // askUser: Fragen extrahieren, Event emittieren, Stop-Signal merken.
      const asked = extractAskUser(call);
      if (asked && asked.length > 0) {
        askedQuestions = asked;
        yield { kind: "question", questions: asked };
      }

      let llmContent: string;
      if (r.status === "fulfilled") {
        // Immer alle Fragments streamen; der Client dedupliziert + merged.
        // Wichtig, weil spaetere Tool-Calls dasselbe Fragment mit zusaetzlichen
        // Relations liefern koennen (z.B. Leistung aus Suche vs. aus Detail).
        for (const f of r.value.fragments) {
          const key = `${f.type}:${f.id}`;
          if (!emitted.has(key)) {
            emitted.add(key);
            fragmentCount++;
          }
          yield { kind: "fragment", fragment: f };
        }
        llmContent = JSON.stringify(r.value.llmView);
        yield {
          kind: "tool_result",
          name: call.function.name,
          preview: llmContent.length > 200 ? llmContent.slice(0, 200) + "…" : llmContent,
        };
      } else {
        llmContent = JSON.stringify({ error: String(r.reason).slice(0, 300) });
        yield {
          kind: "error",
          name: call.function.name,
          message: String(r.reason).slice(0, 300),
        };
      }

      messages.push({
        role: "tool",
        tool_call_id: call.id,
        name: call.function.name,
        content: llmContent,
      });
    }

    // Nach askUser sofort stoppen — Antwort vom Nutzer wird als neuer
    // Run geschickt, kein Session-State noetig.
    if (askedQuestions) {
      yield {
        kind: "stop",
        stopReason: "waiting_for_user",
        toolCallCount,
        fragmentCount,
      };
      return;
    }
  }
  yield {
    kind: "stop",
    stopReason: "max_iterations",
    toolCallCount,
    fragmentCount,
  };
}

async function execToolCall(
  c: ToolCall,
): Promise<{ llmView: Record<string, unknown>; fragments: Fragment[] }> {
  let args: Record<string, unknown>;
  try {
    args = JSON.parse(c.function.arguments) as Record<string, unknown>;
  } catch {
    throw new Error(`Ungueltige Tool-Argumente: ${c.function.arguments}`);
  }
  const inv: ToolInvocation = { name: c.function.name, arguments: args };
  return runTool(inv);
}
