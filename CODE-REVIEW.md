# Code review notes

A self-review from 2026-05-11, sorted by category, with an assessment at the
end.

> **Historical note.** This review was written while the project was one of
> several prototype iterations, and `src/lib/` was then shared with a sibling
> prototype via a symlink. In this repository `src/lib/` is a standalone copy,
> so the "change it in the other prototype" caveats below are historical
> context, not current constraints.

---

## 1. What stays as it is (substantially clean)

- **Two-stage separation** between Fragment Selector and Grounded Generator —
  the architecture holds.
- **Two-layer tool output** (`llmView` vs. `fragments`) — cleanly thought out.
- **System prompts** in both agents — precise, with a grounding obligation,
  no filler.
- **ID suffix matching** in `chunks.ts` (`idMatches()`) — a pragmatic way to
  deal with PVOG inconsistency, with a comment explaining why.
- **Auto-fetch of organisations** in `getServiceDetail` — reduces loop
  iterations without losing completeness.
- **Streaming design** — async generator + SSE, the client merges via
  `mergeFragment`. No visible race conditions.
- **Mode initial/refine** with `previousFragmentIds` — a pattern for
  iterative refinement without session state.

---

## 2. Small fixes (worth doing)

### 2.1 useAskAgent: remove the type-hint hack

`src/lib-mobile/useAskAgent.ts:175`:

```ts
// Convenience type hint, otherwise TS complains at consumers about the Leistung type.
void (null as unknown as Leistung);
```

It stands out immediately on reading. If the import really only serves as a
trigger for type resolution, that is a symptom of a missing re-exported type
definition. Cleaner fix:

- Check whether `Leistung` is still used in the file at all.
- If not: remove the import + hack entirely.
- If yes: a regular type import, no `void`.

### 2.2 useAskAgent: add an AbortController

Top comment:

```ts
// Multiple calls to `ask()` may not abort a running stream —
// if you need that, retrofit an abort signal.
```

A known bug, low-hanging fruit. Hold a ref to the current `AbortController`
in the hook, abort the previous one before each new `ask()`,
`fetch(..., { signal })`. About 8 lines.

### 2.3 Check useExplain analogously

`src/lib-mobile/useExplain.ts` not read — probably the same pattern, the same
gap.

### 2.4 Naming: two `agent.ts`

`src/lib/agent.ts` and `src/lib-explain/agent.ts` are both called `agent.ts`.
Jumping between the files, you have to read the path, not the filename.

Options:
- Rename: `fragment-agent.ts` and `explain-agent.ts`, adjusting consumer
  imports.
- Pragmatic: leave it, because "the folder path is the namespace" is the
  project's convention anyway.

My vote: leave it. The win is small.

### 2.5 explain.ts fake-streaming delay

`src/api/explain.ts:71` — a fixed `sleep(35)` between segments.

```ts
// Fake streaming: validated segments sentence by sentence with a small delay.
```

Works. If you want to A/B test: make it a query parameter (`?delay=0` for
tests). Not a must.

---

## 3. Medium fixes (only with a reason)

### 3.1 Make chunk IDs stricter

`shortLeistungId` and `shortOrgId` make suffix cuts on a heuristic basis.
With two services that share a suffix there would be collisions. In practice
probably not relevant (L-IDs in PVOG come from a large namespace), but anyone
leaving demo status should check this.

### 3.2 Make the Stage 2 model configurable

In `lib-explain/agent.ts:110` `qwen/qwen3.5-35b-a3b` is hard-coded as the
default. `/api/explain` does pass `model` through, but no default comes from
the UI. If other models are tested, centralise this once.

### 3.3 Mermaid / Markdown output extension

Stage 2 generates plain text + lists. If the UI wants a more structured
display (headings, embedded tables), the system prompt + splitter would have
to be adjusted. Currently explicitly out of scope — "max ~180 words, 3-6
paragraphs".

---

## 4. Where I would not touch anything

- **`main.tsx` KERN theme hack** — works, is well commented; the complexity
  comes from KoliBri's shadow-DOM model, not from our code.
- **`chunks.ts` splitSentences** — a naive splitter, marked in the comment as
  "good enough for the demo". An improvement would be a real sentence
  splitter (`Intl.Segmenter`), but the risk vs. benefit is unclear.

---

## 5. Assessment

The architecture is sound and the code is substantially clean. The open
items are small and clearly bounded: the type-hint hack and the missing
AbortController in the SSE hooks are the two worth doing; everything else is
observation, not a defect.
