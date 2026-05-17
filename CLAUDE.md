# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with
code in this repository.

## Layout

- `src/lib/` — the data layer: PVOG wrapper, tool-loop agent, Mistral/
  OpenRouter client, fragment types (`pvog.ts`, `tools.ts`, `agent.ts`,
  `types.ts`, `mistral.ts`, `helpers.ts`, `env.ts`).
- `src/lib-explain/` — the separate Grounded-Generator agent (Stage 2).
- `src/lib-mobile/` — the SSE-consuming React hooks (`useAskAgent`,
  `useExplain`).
- `src/api/` — the endpoint handlers, mounted as Vite middleware.
- `src/components/` — the React views.

See [ARCHITECTURE.md](ARCHITECTURE.md) for how the two stages prevent
hallucination.

## Commands

- `npm run dev` — prebuild + Vite on :4324 (host, reachable on the LAN)
- `npm run build` — prebuild + Vite build
- `npm run preview` — static build preview
- `npm run typecheck` — `tsc --noEmit`, strict + noUnusedLocals

**Secrets** in an external `.env` (`MISTRAL_API_KEY`, `OPENROUTER_API_KEY`),
loaded by `src/lib/env.ts`. Keys stay server-side — the API handlers run as
Vite middleware, there is no fetch from the browser.

## Prebuild: do not remove

`npm run dev` depends on a chain of `prebuild:*` scripts that copy KoliBri
assets from `node_modules/@public-ui/*` into `public/`:

- `public/assets/` — KoliBri theme assets (kern-v2, fonts, images)
- `public/kolicons.woff2`, `public/kolicons.*` — **document root**, because
  the `@font-face` rules injected into the shadow DOM use the relative URL
  `kolicons.woff2`
- `public/webfonts/fa-*` — FontAwesome webfonts, because the KERN_V2 theme
  ships `@font-face` rules with `../webfonts/fa-solid-900…`
- `public/fonts/` — Material Symbols

Without the prebuild, icon fonts are missing and KoliBri renders boxes. If
icons suddenly disappear: first check whether the prebuild ran. (`public/` is
generated and gitignored.)

## KoliBri bootstrap

`src/main.tsx` calls `bootstrap([KERN_V2], defineCustomElements, {...})`
**once** before `createRoot(...).render(...)`. The theme is locked after
`bootstrap` — a later `patchTheme()` is rejected. Do not switch it
afterwards; change it in the bootstrap call instead.

Imports:

- Components: `@public-ui/react-v19` (typed React 19 wrappers, e.g.
  `KolButton`, `KolInputText`, `KolDetails`, `KolCard`, `KolBadge`,
  `KolAlert`, `KolDrawer`, `KolProgress`)
- Theme: `@public-ui/themes` → `KERN_V2`
- Custom-elements loader: `@public-ui/components/loader` → `defineCustomElements`

UI rule: **KoliBri first, always.** If a requirement cannot be expressed in
KoliBri (e.g. a real combobox), **ask** — do not silently fall back to
third-party widgets or raw HTML. The existing combobox solution in
`LocationPicker.tsx` (KolInputText + a custom dropdown) is the documented
compromise; it is not a licence for further custom builds.

## API middleware

`vite.config.ts` mounts a mini plugin that registers four endpoints as
Connect middleware — there is **no** separate server:

| Path | Method | Handler | Purpose |
|---|---|---|---|
| `/api/ask` | POST | `src/api/ask.ts` → `askAgentStream` | Fragment Selector loop, SSE |
| `/api/locations` | GET | `src/api/locations.ts` → `suggestLocations` | autocomplete for LocationPicker |
| `/api/locations/reverse` | GET | `src/api/locations-reverse.ts` → `reverseLocation` | lat/lon → place (BKG, flaky) |
| `/api/explain` | POST | `src/api/explain.ts` → `lib-explain/agent.ts` | Grounded Generator with citation validation, SSE |

SSE format throughout: `data: <json>\n\n` per event, `data: [DONE]\n\n` at
the end. Handlers write directly to `ServerResponse`, no Web Streams adapter.

For production the output of this middleware would have to be moved into a
real Node app — dev mode is not a deployment target.

## `lib-explain/` — the second agent

Separate from the Fragment Selector loop (which never generates text), this
is **a generating agent** with hard safeguards:

1. `chunks.ts` builds a list of `[id] fact` chunks from `Fragment<Leistung>`
   + all other fragments (deterministic, no LLM involvement).
2. `agent.ts` sends the chunks + system prompt to the LLM, which paraphrases
   and backs every factual sentence with `[ref:id]`.
3. The output is parsed sentence by sentence. Sentences without at least one
   valid ref are flagged.
4. **One** retry with a hint about the missing evidence. After that,
   unsourced sentences **are discarded**, not shown.
5. `/api/explain` streams the validated segments sentence by sentence to the
   frontend (fake streaming with a ~35 ms delay, so token streaming does not
   break the retry model).

If anything is changed here: the core contract is that the user never sees a
sentence that is not covered by a chunk. Do not loosen the validation.

## Debug switch

`?debug` (or `?debug=1`) in the URL enables the tool log, location meta, and
stop info in `Ask.tsx`. The default view is deliberately clean — always hide
new diagnostic output behind `DEBUG`.

## Language

Code, identifiers, commit messages: English. Comments, system prompts,
user-facing strings: German (the product is for German public
administration). Do not translate existing German comments when editing.
