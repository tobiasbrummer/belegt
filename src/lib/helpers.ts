// Kleine Pure-Helpers fuer Shape-Normalisierung. Kein Netzwerk.

import type {
  Anschrift,
  Erreichbarkeit,
  I18n,
  Kontaktperson,
} from "./types.js";

/** Erster I18n-Wert mit bevorzugter Sprache, Fallback auf ersten Eintrag. */
export function pickI18n(
  values: I18n[] | undefined,
  preferredLang = "de",
): string | undefined {
  if (!values || values.length === 0) return undefined;
  return (values.find((v) => v.languageCode === preferredLang) ?? values[0])
    .value;
}

/** Erreichbarkeits-Liste in typisierte Kanaele aufgeteilt. */
export type Kontakt = {
  email?: string;
  phone?: string;
  mobile?: string;
  fax?: string;
  deMail?: string;
  website?: string;
  onlineId?: string;
  raw: Erreichbarkeit[];
};

export function parseErreichbarkeit(
  list: Erreichbarkeit[] | undefined,
): Kontakt {
  const k: Kontakt = { raw: list ?? [] };
  for (const e of list ?? []) {
    const v = e.kennung;
    switch (e.kanal.code) {
      case "01":
        k.email ??= v;
        break;
      case "02":
        k.phone ??= v;
        break;
      case "03":
        k.mobile ??= v;
        break;
      case "04":
        k.fax ??= v;
        break;
      case "05":
        k.deMail ??= v;
        break;
      case "06":
        k.website ??= v;
        break;
      case "07":
        k.onlineId ??= v;
        break;
    }
  }
  return k;
}

/** Anzeigename: "Frau Verena Holl". */
export function kontaktpersonDisplayName(kp: Kontaktperson): string {
  const parts = [pickI18n(kp.anrede), kp.vorname, kp.familienname].filter(
    (p): p is string => Boolean(p),
  );
  return parts.join(" ");
}

/** Adresse als einzeilige String-Darstellung. */
export function formatAnschrift(a: Anschrift | undefined): string {
  if (!a) return "";
  const line1 = [a.strasse, a.hausnummer].filter(Boolean).join(" ");
  const line2 = [a.postleitzahl, a.ort].filter(Boolean).join(" ");
  return [line1, line2].filter(Boolean).join(", ");
}
