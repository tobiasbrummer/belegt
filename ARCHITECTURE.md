# ARCHITECTURE.md — belegt

A companion to `CLAUDE.md`. CLAUDE.md describes the tooling and the KoliBri /
KERN specifics — this document explains the architecture itself: *how* the
system prevents the LLM from producing administrative hallucinations.

Audience: a reviewer, a hiring manager, or Toby himself in six months.
Reading time ~10 minutes.

---

## 1. Problem statement

Classic LLM administration demos have two failure modes:

1. **Wrong selection.** The LLM suggests a service that does not exist in
   this municipality, or the wrong variant. ("You need the trade licence,
   you get it at the citizens' office" — both reconstructed from world
   knowledge, not from the federal service catalogue.)
2. **Wrong explanation.** The selection is correct, but the surrounding text
   contains invented details: deadlines, fees, responsibilities. Hard to
   spot, because they sound plausible.

Neither failure mode disappears through better prompting — only through
architecture. `belegt` resolves them structurally, with two clearly
separated LLM stages that have different degrees of freedom.

---

## 2. Two-stage architecture

```
┌──────────────────────┐         ┌──────────────────────┐
│  Stage 1             │         │  Stage 2             │
│  Fragment Selector   │  ───▶   │  Grounded Generator  │
│  (lib/agent.ts)      │         │  (lib-explain/...)   │
│                      │         │                      │
│  The LLM may only    │         │  The LLM may write   │
│  call tools, NO text │         │  text, but only with │
│                      │         │  [ref:id] evidence   │
└──────────────────────┘         └──────────────────────┘
        │                                  │
        ▼                                  ▼
   Fragments from PVOG              validated sentences
   (UI rendering)                   (UI display)
```

**Core idea:** both stages reduce the LLM to a role in which hallucination
has no leverage. Stage 1 generates no user-visible text at all. Stage 2 may
write text, but every factual sentence needs a checkable reference to a
chunk of the API response.

---

## 3. Stage 1 — Fragment Selector loop

**Files:** `src/lib/agent.ts`, `src/lib/tools.ts`, `src/api/ask.ts`.

### 3.1 What happens

The LLM receives the user request and a tool list. It calls tools; every
tool call hits PVOG and produces *fragments* (services, life situations,
organisations, contact persons, forms). The loop ends either via
`markRelevant + DONE`, via `askUser`, or via an iteration limit (12 calls).

### 3.2 The tools

| Tool | What it does | Role |
|---|---|---|
| `resolveLocation` | Place name → ARS (12-digit regional key) | Entry point |
| `getLebenslagen` | Top-level categories (e.g. "Mobility", "Birth") | Navigation |
| `expandLebenslage` | Sub-categories of a life situation | Navigation |
| `findServices` | Full-text search for services in an ARS | Search (narrow) |
| `findServicesExpanded` | Several queries in parallel, reranked by match count | Search (broad, everyday language) |
| `getServiceDetail` | Full text + forms + organisation IDs + auto-fetch of the org units | Deep dive |
| `getOrganisationWithContacts` | Authority with address + contact persons | Deep dive |
| `askUser` | Clarifying questions with 2-5 options | Pseudo-tool, stops the agent |
| `markRelevant` | Score 1-5 per service + stop signal | Pseudo-tool, ends the loop |

`askUser` and `markRelevant` are pseudo-tools — they make no PVOG calls, but
are interpreted by the agent loop as control signals.

### 3.3 Two-layer tool output

Each tool executor returns two views (`src/lib/tools.ts`, type `ToolResult`):

- `llmView` — a compact projection for the model. Token-cheap. E.g. for a
  service only `{id, name, teaser, organisationIds}`.
- `fragments` — the complete data for the UI. **Not** seen by the LLM; they
  go straight into the collector and to the frontend.

This decouples the *selection* (what do we show) from the *content* (what is
in it). The model decides on a reduced view; the UI renders the full
version. The token budget stays small without the UI being cut down.

### 3.4 Auto-fetch of organisations

`getServiceDetail` fetches not only the service, but also (in parallel, max
3) the associated organisational units via `getOrganisationJZuFi`. Address +
contact person are therefore always included, without the LLM having to
trigger `getOrganisationWithContacts` explicitly. This reduces iterations and
sources of error.

### 3.5 Grounding for `askUser`

The system prompt forces the model to call at least one search tool before
every `askUser`. The options must come from the results of that search — no
invented answer choices. If the search is empty: no `askUser`, but end
transparently with `markRelevant([], {})` and `DONE`.

Example: the user says "car" → `findServicesExpanded(queries=["vehicle",
"registration"])` → results: vehicle registration, re-registration,
deregistration → `askUser` with exactly those three options.

### 3.6 Initial vs. refine

Two modes (`AskAgentOptions.mode`):

- **initial** — `askUser` is forbidden. Better to search broadly and show
  fragments. The user decides.
- **refine** — the user has already seen fragments and says "doesn't fit".
  Now `askUser` may be used to narrow down. The previously shown fragment IDs
  are passed via `previousFragmentIds` so the model knows what *not* to
  suggest again.

### 3.7 Streaming

`askAgentStream` is an async generator. Per tool call it emits several
`AgentEvent`s:

- `tool_call` — before the call
- `tool_result` — preview after a successful call
- `fragment` — one event per fragment (including duplicates; the client
  deduplicates + merges)
- `relevant` — when `markRelevant` was evaluated
- `question` — when `askUser` emits questions
- `error` / `stop`

`src/api/ask.ts` turns this into SSE (`text/event-stream`). The frontend
(`src/lib-mobile/useAskAgent.ts`) consumes the events and merges fragments in
a state-safe way.

### 3.8 Fragment merge in the client

Later events can deliver the same fragment key (`type:id`) with additional
relations (e.g. first from `findServices` with sparse data, then from
`getServiceDetail` with full `raw`). `mergeFragment` overwrites `raw` (newer
detail wins) and unions the relations. Important, because otherwise list hits
could overwrite the detail state and the UI would lose data.

---

## 4. Stage 2 — Grounded Generator

**Files:** `src/lib-explain/chunks.ts`, `src/lib-explain/agent.ts`,
`src/api/explain.ts`.

### 4.1 What happens

When the user clicks a service, Stage 2 comes into play:

1. **Chunks** are built deterministically from the service + associated
   fragments. Each chunk has a short ID and a fact text. No LLM involvement.
2. The **LLM** receives the chunks as a prompt and is asked to paraphrase —
   understandable, informal, short sentences. Every factual sentence must
   cite one or more chunks with `[ref:id]`.
3. The **validator** parses the output sentence by sentence. `[ref:id]` are
   checked against the chunk IDs. Unknown IDs are invalid.
4. **Retry** — if at least one sentence is unsourced, a single retry with a
   concrete hint about which sentences are missing. No more than that, or the
   model spirals.
5. **Discard** — sentences that are still unsourced after the retry are not
   shown. They land in `droppedSentences` for debugging.

### 4.2 Chunker details

`buildChunks` (`chunks.ts`) extracts from:

- Service: teaser, description, details[] (title + text), synonyms
- Organisations from `relations.organisations`: name, address, phone, email,
  website
- Contact persons from `relations.contacts` of the organisations
- Forms from `relations.forms`
- Online services from `relations.onlineServices`

Each sentence is stored as its own chunk. Short, deterministic IDs:
`L1709.teaser.s0`, `L1709.d2.s1`, `OE3314.phone`, `OE3314.kp0.email`. Short
IDs save tokens and are easier to validate in the output.

**PVOG ID inconsistency:** `service.organisationIds` partly contains
prefixed IDs (`B100019.OE.113314750`), but the fragments are stored under
`113314750`. `idMatches()` does a suffix comparison so both notations match.

### 4.3 Validator heuristic

`validateSentence` also accepts sentences without `[ref:id]` if they are
*transitional*: short + ending with `:`, or starting with "Here is", "This is
how", "The following", "The most important". Kept very selective —
everything else needs evidence.

### 4.4 Streaming

`/api/explain` sends:

1. Immediately: `chunks` (the complete list, so the frontend can resolve refs
   without recomputing)
2. Per validated segment: `segment` with text + refs, with a 35 ms delay
   between segments ("fake streaming")
3. Optionally: `dropped` with a sample of the discarded sentences
4. Completion: `done` + segment count

Real token streaming is not possible, because the retry mechanism needs the
entire output.

---

## 5. Frontend

Plain React 19 with the `@public-ui/react-v19` wrappers (KoliBri). Three views:

- `MobileSearch` — search field + location picker
- `MobileResults` — fragment list, filtered by `score >= 3`
- `MobileDetail` — service detail + explain stream + accordion of the source chunks

### 5.1 useAskAgent

An SSE reader that turns `AgentEvent`s into React state: `fragments`,
`relevantIds`, `relevantScores`, `loading`, `error`. Fragment merge as
described in 3.8.

### 5.2 useExplain

Analogous: consumes the `/api/explain` SSE, builds up `segments` + `chunks`.

### 5.3 KERN_V2 theming hack

`src/main.tsx` patches the KERN_V2 theme closure: FontAwesome CSS is fetched
at runtime and spliced into the GLOBAL slot, plus a bridge between our design
tokens and the `--kern-*` variables. KoliBri renders into shadow DOMs, so the
CSS has to reach every shadow root via adopted style sheets — not via a
global `<link>`.

---

## 6. API layer

Four SSE endpoints, no separate server. Vite middleware in `vite.config.ts`:

| Path | Method | Handler | Purpose |
|---|---|---|---|
| `/api/ask` | POST | `askAgentStream` | Stage 1 |
| `/api/explain` | POST | `explain` + chunks | Stage 2 |
| `/api/locations` | GET | autocomplete | location picker |
| `/api/locations/reverse` | GET | lat/lon → place | geo init |
| `/api/lebenslage` | GET | life-situation tree | (reserve) |

Secrets in an external `.env`, loaded by `src/lib/env.ts`. Keys stay
server-side; the browser never sees them.

**Production note:** Vite middleware is not a deployment target. For
production the handlers would have to be moved into a real Node app (Hono,
Fastify, etc.).

---

## 7. What this architecture guarantees

| Failure mode | How it is prevented |
|---|---|
| LLM invents services | Stage 1 only shows fragments from PVOG responses |
| LLM invents IDs/codes/parameters | System prompt + validation; pseudo-tools have no PVOG backend, but their args are checked against the tool schema |
| LLM invents details in the explanation | Stage 2 discards every sentence without a valid `[ref:id]` |
| LLM guesses the wrong city | `locationContext` is passed in, default is Heilbronn; the system prompt forbids other cities |
| LLM overpopulates the UI | The score filter `< 3` hides weak hits |
| Loops | `maxIterations = 12` |
| `askUser` with invented options | Grounding obligation in the prompt + tool schema (no free text) |

---

## 8. What is *not* guaranteed

- PVOG data quality. If the source is wrong, the display is wrong.
- LLM tool selection. The LLM can pick the *wrong* tool for a use case — then
  the search is not hallucinated, but incomplete.
- Completeness of the administrative landscape. PVOG covers federal services
  + the states, but not every municipality is maintained equally.

The system prevents *hallucination*, not *incompleteness*. Those are two
different problems.
