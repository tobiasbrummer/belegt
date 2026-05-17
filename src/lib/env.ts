// Minimaler .env-Loader. Sucht /workspace/.env (fix) und lokales .env.
// Nur KEY=VALUE-Zeilen, keine Quotes-/Escaping-Magie.

import { readFileSync } from "node:fs";

const CANDIDATES = ["/workspace/.env", ".env"];

let loaded = false;

export function loadEnv(): void {
  if (loaded) return;
  for (const path of CANDIDATES) {
    try {
      const raw = readFileSync(path, "utf8");
      for (const line of raw.split("\n")) {
        const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
        if (!m) continue;
        const [, key, value] = m;
        let v = value;
        if (
          (v.startsWith('"') && v.endsWith('"')) ||
          (v.startsWith("'") && v.endsWith("'"))
        ) {
          v = v.slice(1, -1);
        }
        if (process.env[key] === undefined) process.env[key] = v;
      }
    } catch {
      // datei fehlt — naechste probieren
    }
  }
  loaded = true;
}

export function requireEnv(name: string): string {
  loadEnv();
  const v = process.env[name];
  if (!v) throw new Error(`Env-Variable ${name} fehlt. In /workspace/.env hinterlegen.`);
  return v;
}
