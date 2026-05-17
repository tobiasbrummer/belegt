// LLM-Konfiguration via URL-Parameter:
//   ?provider=mistral|openrouter|local   — schaltet den Endpoint
//   ?model=<id>                          — ueberschreibt das Default-Modell
// Beide optional; was nicht gesetzt ist, faellt im Backend auf den Default
// in `agent.ts` zurueck.

export type ProviderName = "mistral" | "openrouter" | "local";

function urlParams(): URLSearchParams | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search);
}

export function getProviderFromUrl(): ProviderName | undefined {
  const v = urlParams()?.get("provider");
  if (v === "mistral" || v === "openrouter" || v === "local") return v;
  return undefined;
}

export function getModelFromUrl(): string | undefined {
  const v = urlParams()?.get("model")?.trim();
  return v ? v : undefined;
}
