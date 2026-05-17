// Datenextraktion fuer das Mobile-Layout. Ziel: kompakte Werte fuer
// Cards (Betrag statt ganzer Kosten-Absatz, Zeitspanne statt langer
// Erklaerung). Wenn nichts Klares extrahierbar ist, lieber `null`
// zurueckgeben — die UI blendet das Feld dann komplett aus, statt
// langen Freitext anzuzeigen.

import type { Fragment, Leistung } from "../lib/types";

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function findSection(l: Leistung, category: string): string | null {
  const hit = (l.details ?? []).find((d) => d?.xZufiCategory === category);
  if (!hit || typeof hit.text !== "string") return null;
  const text = stripHtml(hit.text);
  return text.length > 0 ? text : null;
}

const NULL_PHRASES = /\b(nicht angegeben|nicht angeg|unbekannt|keine angabe)\b/i;
const FREE_PHRASES =
  /\b(kostenlos|kostenfrei|geb(?:ü|ue)hrenfrei|fallen keine kosten an|keine kosten|keine geb(?:ü|ue)hren)\b|^keine\.?$/i;

/** Liefert kompakten Kosten-Wert: Betrag wie "47 €" / "Kostenlos" / null. */
export function extractKosten(l: Leistung): string | null {
  const text = findSection(l, "KOSTEN");
  if (!text) return null;
  if (NULL_PHRASES.test(text)) return null;
  if (FREE_PHRASES.test(text)) return "Kostenlos";
  // Erster konkreter Eurobetrag.
  const m = text.match(/(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:€|EUR(?!O)|Euro)\b/i);
  if (m) return `${m[1].replace(".", ",")} €`;
  // Range "5–47 €" / "5 bis 47 Euro"
  const r = text.match(
    /(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:[-–—]|bis)\s*(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:€|EUR(?!O)|Euro)\b/i,
  );
  if (r) return `${r[1].replace(".", ",")}–${r[2].replace(".", ",")} €`;
  return null;
}

const TIME_UNIT = /(Werktage?|Tage?|Wochen?|Monate?|Stunden?|Minuten?|Jahre?)/i;

/** Liefert kompakte Bearbeitungsdauer: "5–10 Werktage" / "ca. 1 Stunde" / null. */
export function extractDauer(l: Leistung): string | null {
  const text = findSection(l, "BEARBEITUNGSDAUER");
  if (!text) return null;
  if (NULL_PHRASES.test(text)) return null;
  // Range: "5-10 Werktage" / "5 bis 10 Tage"
  const r = text.match(
    new RegExp(`(?:ca\\.?\\s*)?(\\d{1,4})\\s*(?:[-–—]|bis)\\s*(\\d{1,4})\\s*${TIME_UNIT.source}`, "i"),
  );
  if (r) return `${r[1]}–${r[2]} ${r[3]}`;
  // Single: "10 Tage" / "1 Stunde" / "ca. 2 Wochen"
  const m = text.match(
    new RegExp(`(?:ca\\.?\\s*|bis\\s*(?:zu\\s*)?(?:ca\\.?\\s*)?)?(\\d{1,4})\\s*${TIME_UNIT.source}`, "i"),
  );
  if (m) return `${m[1]} ${m[2]}`;
  return null;
}

/** Erste FRIST als kompakter Text (1 Satz). */
export function extractFrist(l: Leistung): string | null {
  const text = findSection(l, "FRIST");
  if (!text) return null;
  const m = text.match(/^[^.!?]+[.!?]/);
  const out = (m ? m[0] : text).trim();
  return out.length > 80 ? out.slice(0, 79) + "…" : out;
}

/** Kurzbeschreibung — nimmt `description` (HTML), strippt, liefert ersten Satz. */
export function extractKurzbeschreibung(l: Leistung): string | null {
  const raw = (l.description ?? l.teaser ?? "").trim();
  if (!raw) return null;
  const text = stripHtml(raw);
  if (!text) return null;
  // Erste 1–2 Saetze, max ~180 Zeichen.
  const m = text.match(/^([^.!?]+[.!?](?:\s+[^.!?]+[.!?])?)/);
  const out = (m ? m[0] : text).trim();
  return out.length > 200 ? out.slice(0, 199) + "…" : out;
}

/** Erste verlinkte Organisation aus relations.organisations als Fragment. */
export function extractZustaendig(
  leistung: Fragment<Leistung>,
  allFragments: Fragment[],
): Fragment | null {
  const orgIds = leistung.relations?.organisations ?? [];
  if (orgIds.length === 0) return null;
  return (
    allFragments.find((f) => f.type === "organisation" && f.id === orgIds[0]) ?? null
  );
}

export function hasOnlinedienst(l: Leistung): boolean {
  return (l.onlineServiceLinks ?? []).length > 0;
}

export function hasFormular(l: Leistung): boolean {
  return (l.forms ?? []).length > 0;
}
