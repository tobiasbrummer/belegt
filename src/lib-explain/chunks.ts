// Chunker: Fragment + Relationen → nummerierte Text-Chunks mit IDs.
// Das LLM bekommt die Chunks als `[id] text`-Zeilen und MUSS per `[ref:id]`
// zitieren. Post-Validator prueft gegen die Chunk-Map.

import type {
  Fragment,
  Formular,
  Kontaktperson,
  Leistung,
  Onlinedienst,
  OrganisationJZuFi,
} from "../lib/types";
import { formatAnschrift, parseErreichbarkeit } from "../lib/helpers";

export type Chunk = {
  id: string;
  text: string;
  sourceFragmentId: string;
  sourceFragmentType: string;
  field: string;
};

function stripHtml(s: string | undefined): string {
  return (s ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Naiver Satz-Splitter: endet mit . ! ? oder : gefolgt von Whitespace + Grossbuchstabe,
// oder am Absatzende. Umlaute in [A-ZÄÖÜ].
function splitSentences(text: string): string[] {
  if (!text) return [];
  const cleaned = text.trim();
  if (cleaned.length === 0) return [];
  const parts = cleaned
    .split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ0-9])/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  // Zu kurze Fragmente (z.B. "z.B.") an Vorgaenger anhaengen — im Post-Prozess
  // ignorieren wir die jetzt einfach, Splitter ist gut genug fuer Demo.
  return parts;
}

function shortLeistungId(id: string): string {
  // L100022.LB.981-99008001012002 → L22 (letzte 3 Ziffern vor dem ersten Punkt-Block)
  const m = id.match(/L(\d+)/);
  return m ? `L${m[1].slice(-4)}` : id.slice(0, 6);
}

function shortOrgId(id: string): string {
  const m = id.match(/[A-Z]?(\d{2,})/);
  return m ? `OE${m[1].slice(-4)}` : id.slice(0, 6);
}

// PVOG ist inkonsistent bei OE-IDs: Leistung.relations.organisations
// fuehrt prefixed IDs ("B100019.OE.113314750"), aber OE-Fragments koennen
// auch mit Short-IDs ("113314750") gespeichert sein. Darum Suffix-Match.
function idMatches(fragId: string, ref: string): boolean {
  if (fragId === ref) return true;
  if (ref.endsWith(`.${fragId}`)) return true;
  if (fragId.endsWith(`.${ref}`)) return true;
  return false;
}

export function buildChunks(
  primary: Fragment<Leistung>,
  all: Fragment[],
): Chunk[] {
  const out: Chunk[] = [];
  const lShort = shortLeistungId(primary.id);

  // Leistung.teaser
  const teaser = stripHtml(primary.teaser);
  splitSentences(teaser).forEach((s, i) =>
    out.push({
      id: `${lShort}.teaser.s${i}`,
      text: s,
      sourceFragmentId: primary.id,
      sourceFragmentType: "leistung",
      field: "teaser",
    }),
  );

  // Leistung.description (HTML, aus raw)
  const desc = stripHtml(primary.raw?.description);
  if (desc && desc !== teaser) {
    splitSentences(desc).forEach((s, i) =>
      out.push({
        id: `${lShort}.desc.s${i}`,
        text: s,
        sourceFragmentId: primary.id,
        sourceFragmentType: "leistung",
        field: "description",
      }),
    );
  }

  // details[]: strukturierte Abschnitte der Leistung (Voraussetzungen, Verfahrensablauf,
  // Kosten, Fristen, ...). PVOG liefert hier den Haupttext.
  const details =
    ((primary.raw as unknown as {
      details?: Array<{ title?: string; text?: string; xZufiCategory?: string }>;
    })?.details) ?? [];
  details.forEach((d, dIdx) => {
    const dTitle = (d.title ?? "").trim();
    const dText = stripHtml(d.text);
    if (!dTitle || !dText || dText === "nicht angegeben" || dText === desc || dText === teaser) return;
    // Titel als eigener Chunk (damit LLM sich auf Abschnittsnamen beziehen kann)
    out.push({
      id: `${lShort}.d${dIdx}.title`,
      text: dTitle,
      sourceFragmentId: primary.id,
      sourceFragmentType: "leistung",
      field: `details[${dIdx}].title`,
    });
    splitSentences(dText).forEach((s, i) =>
      out.push({
        id: `${lShort}.d${dIdx}.s${i}`,
        text: s,
        sourceFragmentId: primary.id,
        sourceFragmentType: "leistung",
        field: `details[${dIdx}].text`,
      }),
    );
  });

  // Synonyme als separater Chunk (hilfreich damit LLM alternative Begriffe kennt)
  const syns = (primary.raw as Leistung | undefined)?.synonyms ?? [];
  if (syns.length > 0) {
    out.push({
      id: `${lShort}.synonyms`,
      text: `Auch bekannt als: ${syns.join(", ")}`,
      sourceFragmentId: primary.id,
      sourceFragmentType: "leistung",
      field: "synonyms",
    });
  }

  // Organisationen aus Relations (mit Suffix-Fallback wegen PVOG-ID-Inkonsistenz)
  const orgRefs = primary.relations?.organisations ?? [];
  const orgs = all.filter(
    (f) => f.type === "organisation" && orgRefs.some((r) => idMatches(f.id, r)),
  ) as Fragment<OrganisationJZuFi>[];

  orgs.forEach((oe) => {
    const oShort = shortOrgId(oe.id);
    out.push({
      id: `${oShort}.name`,
      text: oe.title,
      sourceFragmentId: oe.id,
      sourceFragmentType: "organisation",
      field: "title",
    });
    const addr = formatAnschrift(oe.raw?.anschrift?.[0]);
    if (addr) {
      out.push({
        id: `${oShort}.addr`,
        text: addr,
        sourceFragmentId: oe.id,
        sourceFragmentType: "organisation",
        field: "anschrift",
      });
    }
    const k = parseErreichbarkeit(oe.raw?.erreichbarkeit);
    if (k.phone)
      out.push({
        id: `${oShort}.phone`,
        text: `Telefon: ${k.phone}`,
        sourceFragmentId: oe.id,
        sourceFragmentType: "organisation",
        field: "erreichbarkeit.phone",
      });
    if (k.email)
      out.push({
        id: `${oShort}.email`,
        text: `E-Mail: ${k.email}`,
        sourceFragmentId: oe.id,
        sourceFragmentType: "organisation",
        field: "erreichbarkeit.email",
      });
    if (k.website)
      out.push({
        id: `${oShort}.web`,
        text: `Webseite: ${k.website}`,
        sourceFragmentId: oe.id,
        sourceFragmentType: "organisation",
        field: "erreichbarkeit.website",
      });

    // Kontaktpersonen dieser Organisation (ebenfalls Suffix-Match)
    const contactRefs = oe.relations?.contacts ?? [];
    const contacts = all.filter(
      (f) =>
        f.type === "kontaktperson" &&
        contactRefs.some((r) => idMatches(f.id, r)),
    ) as Fragment<Kontaktperson>[];
    contacts.forEach((kp, cIdx) => {
      const teaserKp = kp.teaser ? ` (${kp.teaser})` : "";
      out.push({
        id: `${oShort}.kp${cIdx}`,
        text: `Ansprechpartner: ${kp.title}${teaserKp}`,
        sourceFragmentId: kp.id,
        sourceFragmentType: "kontaktperson",
        field: "title",
      });
      const kpk = parseErreichbarkeit(kp.raw?.erreichbarkeit);
      if (kpk.phone)
        out.push({
          id: `${oShort}.kp${cIdx}.phone`,
          text: `Telefon ${kp.title}: ${kpk.phone}`,
          sourceFragmentId: kp.id,
          sourceFragmentType: "kontaktperson",
          field: "erreichbarkeit.phone",
        });
      if (kpk.email)
        out.push({
          id: `${oShort}.kp${cIdx}.email`,
          text: `E-Mail ${kp.title}: ${kpk.email}`,
          sourceFragmentId: kp.id,
          sourceFragmentType: "kontaktperson",
          field: "erreichbarkeit.email",
        });
    });
  });

  // Formulare (Suffix-Match)
  const formRefs = primary.relations?.forms ?? [];
  const forms = all.filter(
    (f) => f.type === "formular" && formRefs.some((r) => idMatches(f.id, r)),
  ) as Fragment<Formular>[];
  forms.forEach((fo, fIdx) => {
    out.push({
      id: `${lShort}.form${fIdx}`,
      text: `Formular: ${fo.title}${fo.raw?.uri ? ` (herunterladbar unter ${fo.raw.uri})` : ""}`,
      sourceFragmentId: fo.id,
      sourceFragmentType: "formular",
      field: "title",
    });
  });

  // Online-Dienste (Suffix-Match)
  const odRefs = primary.relations?.onlineServices ?? [];
  const ods = all.filter(
    (f) => f.type === "onlinedienst" && odRefs.some((r) => idMatches(f.id, r)),
  ) as Fragment<Onlinedienst>[];
  ods.forEach((od, oIdx) => {
    out.push({
      id: `${lShort}.od${oIdx}`,
      text: `Online-Dienst: ${od.title}${od.teaser ? ` (${od.teaser})` : ""}`,
      sourceFragmentId: od.id,
      sourceFragmentType: "onlinedienst",
      field: "title",
    });
  });

  return out;
}

export function chunksToPrompt(chunks: Chunk[]): string {
  return chunks.map((c) => `[${c.id}] ${c.text}`).join("\n");
}
