import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { bootstrap } from "@public-ui/components";
import { defineCustomElements } from "@public-ui/components/loader";
import { KERN_V2 } from "@public-ui/themes";
import { App } from "./App";
import "./styles/tokens.css";
import "./styles/app.css";

// KERN_V2 liefert im GLOBAL-Slot nur kolicon-Mappings — kein FontAwesome.
// Die KolButton/KolIcon-API erwartet aber FA-Klassen (z.B. "fa-solid fa-magnifying-glass").
// Loesung: FA-CSS VOR bootstrap in den GLOBAL-Slot der Theme-Closure einspleissen.
// So laedt adopted-style-sheets die FA-Regeln in jeden Kolibri-Shadow-Root.
// Font-URLs im FA-CSS sind relativ (`../webfonts/...`) — die Dateien liefert der
// Prebuild nach /assets/fontawesome-free/webfonts/ UND nach /webfonts/
// (Document-Root, fuer andere Kolibri-Shadow-DOMs wie KolInputText).
// WICHTIG: Dieses Theme muss ein Drop-in-Replacement sein — KERN_V2 ist intern
// die Signatur `(callback) => callback(name, map, options)`; wir extrahieren,
// ergaenzen und geben dieselbe Signatur zurueck.
type ThemeCallback = (
  name: string,
  map: Record<string, string>,
  options: unknown,
) => unknown;
type ThemeClosure = (cb: ThemeCallback) => unknown;

function extendThemeGlobal(theme: ThemeClosure, appendCss: string): ThemeClosure {
  return (theme as unknown as (cb: ThemeCallback) => unknown)(
    (name, map, options) => {
      const nextMap: Record<string, string> = {
        ...map,
        GLOBAL: `${map.GLOBAL ?? ""}\n${appendCss}`,
      };
      return ((cb: ThemeCallback) => cb(name, nextMap, options)) as ThemeClosure;
    },
  ) as ThemeClosure;
}

// Bridge zwischen unseren Design-Tokens und den KERN-Slots, die Kolibri-
// Komponenten intern via `var(--kern-...)` referenzieren. Wird in den
// KERN_V2-GLOBAL-Slot gehaengt (siehe extendThemeGlobal); muss nach den
// KERN-Defaults stehen, sonst gewinnen die Defaults im Cascade.
// Aenderungen am Look: in `tokens.css` die `--color-*`/`--font-*`/`--radius-*`
// anpassen — die Bridge zieht das automatisch in alle Shadow-DOMs.
const KERN_BRIDGE_CSS = `
:root {
  /* Action / Primary */
  --kern-color-action-default: var(--color-primary);
  --kern-color-action-on-default: var(--color-primary-on);
  --kern-color-action-visited: var(--color-primary-hover);

  /* Layout (Body, Hintergruende, Text, Border) */
  --kern-color-layout-background-default: var(--color-bg);
  --kern-color-layout-background-hued: var(--color-surface-alt);
  --kern-color-layout-background-overlay: rgba(17, 21, 28, 0.45);
  --kern-color-layout-border: var(--color-border);
  --kern-color-layout-text-default: var(--color-ink);
  --kern-color-layout-text-muted: var(--color-ink-muted);
  --kern-color-layout-text-inverse: var(--color-primary-on);

  /* Form-Inputs */
  --kern-color-form-input-background: var(--color-surface);
  --kern-color-form-input-background-inverted: var(--color-ink);
  --kern-color-form-input-border: var(--color-border);

  /* Feedback */
  --kern-color-feedback-success: var(--color-success);
  --kern-color-feedback-success-background: var(--color-success-bg);
  --kern-color-feedback-info: var(--color-info);
  --kern-color-feedback-info-background: var(--color-info-bg);
  --kern-color-feedback-warning: var(--color-warn);
  --kern-color-feedback-warning-background: var(--color-warn-bg);
  --kern-color-feedback-danger: var(--color-danger);
  --kern-color-feedback-loader: var(--color-primary);
  --kern-color-feedback-loader-background: var(--color-primary-soft);

  /* Typografie-Familien */
  --kern-typography-font-family-default: var(--font-sans);
  --kern-typography-font-family-fira-sans: var(--font-sans);
  --kern-typography-font-family-fira-mono: var(--font-mono);
  --kern-component-kopfzeile-font-family: var(--font-display);

  /* Border-Radius */
  --kern-metric-border-radius-none: 0;
  --kern-metric-border-radius-small: var(--radius-sm);
  --kern-metric-border-radius-default: var(--radius-md);
  --kern-metric-border-radius-large: var(--radius-lg);
  --kern-metric-border-radius-circle: var(--radius-circle);
}
`;

void (async () => {
  // FA-CSS liefert der Prebuild nach /assets/fontawesome-free/css/all.min.css.
  // Zur Runtime holen, weil @public-ui/themes den Asset-Subpath nicht via
  // package.json-exports rausgibt (waere zur Build-Zeit nicht importierbar).
  const faCss = await fetch("/assets/fontawesome-free/css/all.min.css")
    .then((r) => (r.ok ? r.text() : ""))
    .catch(() => "");

  // Reihenfolge wichtig: erst FA, dann Bridge — Bridge soll am Ende des
  // GLOBAL-CSS stehen, damit sie in der Cascade gewinnt.
  const themedKern = extendThemeGlobal(
    extendThemeGlobal(KERN_V2 as unknown as ThemeClosure, faCss),
    KERN_BRIDGE_CSS,
  );

  await bootstrap(
    [themedKern as unknown as typeof KERN_V2],
    () => {
      defineCustomElements(window);
    },
    {
      environment: import.meta.env.DEV ? "development" : "production",
      theme: { name: "kern-v2" },
      translation: { name: "de" },
    },
  );

  const el = document.getElementById("app");
  if (!el) throw new Error("#app fehlt");
  createRoot(el).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
})();
