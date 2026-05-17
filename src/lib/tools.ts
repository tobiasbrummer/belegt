// Tool-Definitionen + Executor fuer den LLM-Loop.
// Jedes Tool ist ein schmaler Wrapper um pvog.ts, der LLM-freundliche
// Projektionen zurueckgibt (weniger Tokens als die rohen Responses).

import {
  findServices,
  formularToFragment,
  getLebenslagen,
  getOrganisationJZuFi,
  getServiceDetail,
  kontaktpersonToFragment,
  lebenslageToFragment,
  leistungToFragment,
  organisationToFragment,
  resolveLocation,
} from "./pvog.js";
import { formatAnschrift, parseErreichbarkeit, kontaktpersonDisplayName } from "./helpers.js";
import type { ToolDef } from "./mistral.js";
import type { Fragment, Lebenslage, Leistung } from "./types.js";

function findLebenslageByCode(
  nodes: Lebenslage[] | undefined,
  code: string,
): Lebenslage | undefined {
  if (!nodes) return undefined;
  for (const n of nodes) {
    if (n.code === code) return n;
    const hit = findLebenslageByCode(n.children, code);
    if (hit) return hit;
  }
  return undefined;
}

// --- Tool-Schemas ------------------------------------------------------

export const TOOL_DEFS: ToolDef[] = [
  {
    type: "function",
    function: {
      name: "resolveLocation",
      description:
        "Findet den amtlichen Regionalschluessel (ARS) fuer einen deutschen Ortsnamen. IMMER zuerst aufrufen, bevor Leistungen oder Lebenslagen gesucht werden.",
      parameters: {
        type: "object",
        properties: {
          ort: {
            type: "string",
            description: "Name einer deutschen Stadt oder Gemeinde, z.B. 'Heilbronn' oder 'Vellberg'.",
          },
        },
        required: ["ort"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getLebenslagen",
      description:
        "Liefert die Top-Level-Lebenslagen-Kategorien (z.B. 'Mobilitaet und Fahrzeuge', 'Geburt', 'Bauen und Wohnen') fuer ein Gebiet (ARS). Einstieg in die Baum-Navigation. Tiefer mit expandLebenslage.",
      parameters: {
        type: "object",
        properties: {
          ars: { type: "string", description: "ARS des Ortes (12-stellig)" },
        },
        required: ["ars"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "expandLebenslage",
      description:
        "Liefert die Unterkategorien einer Lebenslage. Nutze dies, um von einer groben Kategorie (z.B. 'Mobilitaet und Fahrzeuge') zu spezifischeren Themen (z.B. 'KFZ', 'Fuehrerschein') zu navigieren.",
      parameters: {
        type: "object",
        properties: {
          ars: { type: "string", description: "ARS des Ortes" },
          code: { type: "string", description: "Lebenslagen-Code (aus getLebenslagen), z.B. '1090000'" },
        },
        required: ["ars", "code"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "askUser",
      description:
        "NUR bei echter Mehrdeutigkeit: stelle dem Nutzer 1-3 Klarstellungs-Fragen mit je 2-5 Antwort-Optionen. Beispiel: 'Ausweis' ist mehrdeutig (Personal/Reise/Kinder) — dann ask. NICHT nutzen bei leichter Unsicherheit — da lieber breiter suchen und mehr Fragments sammeln. Nach askUser stoppt der Agent automatisch.",
      parameters: {
        type: "object",
        properties: {
          questions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                question: { type: "string", description: "Kurze Frage, ein Satz." },
                options: {
                  type: "array",
                  items: { type: "string" },
                  description: "2-5 knappe Antwort-Optionen.",
                },
              },
              required: ["question", "options"],
            },
            description: "Liste von 1-3 Fragen, die zusammen ein Sheet bilden.",
          },
        },
        required: ["questions"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "markRelevant",
      description:
        "PFLICHT zum Abschluss: Markiere die IDs aus der Sammlung, die die Nutzer-Anfrage beantworten. Fuer jede LEISTUNGS-ID gib zusaetzlich einen Score 1-5 in `scores` an: 5=perfekter Match, 4=passt gut, 3=passt teilweise, 2=eher nicht, 1=passt nicht. UI filtert Leistungen mit Score < 3 weg. Bewertet ehrlich — lieber wenige hohe Scores als viele mittlere. Score nur fuer Leistungen noetig, andere Fragments (Orga/Kontakt/Formular) brauchen keinen. Direkt nach diesem Call mit 'FERTIG' antworten.",
      parameters: {
        type: "object",
        properties: {
          ids: {
            type: "array",
            items: { type: "string" },
            description: "Fragment-IDs (aus Tool-Ergebnissen), die zur Anfrage passen koennten — auch grenzwertige duerfen rein, Score regelt die Sichtbarkeit.",
          },
          scores: {
            type: "object",
            additionalProperties: { type: "integer", minimum: 1, maximum: 5 },
            description: "Map Leistungs-ID -> Score 1-5. Pflicht fuer JEDE Leistung in `ids`. Leistungen ohne Score werden ausgeblendet.",
          },
        },
        required: ["ids"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "findServicesExpanded",
      description:
        "Wie findServices, aber akzeptiert mehrere Suchbegriffe parallel. Nutze dies bei alltagssprachlichen Anfragen, indem du Fachbegriff-Alternativen mitgibst. Beispiel: User sagt 'Auto zulassen', du rufst mit queries=['KFZ-Anmeldung','Fahrzeug zulassen','Kraftfahrzeug Zulassung'] auf. Ergebnisse werden dedupliziert und nach Uebereinstimmung in mehreren Queries geranked.",
      parameters: {
        type: "object",
        properties: {
          ars: { type: "string", description: "ARS des Ortes" },
          queries: {
            type: "array",
            items: { type: "string" },
            description: "Liste von Suchbegriffen (2-6 Varianten). Fachsprachliche Alternativen zur User-Formulierung.",
          },
          personalMatters: {
            type: "string",
            description: "Optional: Lebenslagen-Code zum Filtern.",
          },
          size: {
            type: "integer",
            description: "Max. Treffer (5..50). Default 10.",
          },
        },
        required: ["ars", "queries"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "findServices",
      description:
        "Sucht Leistungen (Verwaltungs-Angelegenheiten) fuer ein Gebiet. Query (q) oder Lebenslagen-Code (personalMatters) noetig.",
      parameters: {
        type: "object",
        properties: {
          ars: { type: "string", description: "ARS des Ortes (12-stellig)" },
          q: {
            type: "string",
            description:
              "Suchbegriff, z.B. 'Ummeldung' oder 'Personalausweis'. Mindestens 2 Zeichen.",
          },
          personalMatters: {
            type: "string",
            description:
              "Lebenslagen-Code (z.B. '1050200'). Filtert Leistungen nach dieser Lebenslage.",
          },
          size: {
            type: "integer",
            description: "Max. Treffer (5..50). Default 10.",
          },
        },
        required: ["ars"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getServiceDetail",
      description:
        "Liefert Volltext + Details + Formulare + zustaendige Organisationseinheit-IDs fuer eine Leistung.",
      parameters: {
        type: "object",
        properties: {
          ars: { type: "string", description: "ARS des Ortes" },
          id: { type: "string", description: "ID der Leistung (z.B. 'L100022.LB.6001709-...')" },
        },
        required: ["ars", "id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getOrganisationWithContacts",
      description:
        "Liefert Behoerde (Organisationseinheit) inkl. Adresse und Ansprechpartner (Kontaktpersonen mit Telefon/E-Mail, falls gepflegt).",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "OE-ID (z.B. 'L100022.OE.6057119')" },
        },
        required: ["id"],
      },
    },
  },
];

// --- Tool-Executor -----------------------------------------------------

export type ToolInvocation = {
  name: string;
  arguments: Record<string, unknown>;
};

/**
 * Tool-Ergebnis in zwei Schichten:
 * - `llmView` geht an das Modell (kompakt, token-arm)
 * - `fragments` wandert in den Sammler (UI-Rendering, nicht vom Modell gesehen)
 * So entkoppelt sich Auswahl (Modell) von Darstellung (UI).
 */
export type ToolResult = {
  llmView: Record<string, unknown>;
  fragments: Fragment[];
};

export async function runTool(inv: ToolInvocation): Promise<ToolResult> {
  switch (inv.name) {
    case "resolveLocation": {
      const ort = String(inv.arguments.ort ?? "");
      const locs = await resolveLocation(ort);
      return {
        llmView: {
          results: locs.slice(0, 5).map((l) => ({
            ars: l.ars,
            name: l.name,
            plz: l.plz,
            gemeinde: l.gemeinde,
          })),
        },
        // Orte sind kein eigener Fragment-Typ — nur intern fuer Tool-Routing.
        fragments: [],
      };
    }
    case "getLebenslagen": {
      const ars = String(inv.arguments.ars ?? "");
      const tree = await getLebenslagen(ars);
      // Navigationshilfe fuer den LLM — KEINE Fragments emittieren.
      // Die Sammlung bekommt Lebenslagen nur, wenn der LLM sie konkret
      // via expandLebenslage oder findServices(personalMatters=...) benutzt.
      return {
        llmView: {
          roots: tree.map((r) => ({
            code: r.code,
            name: r.name,
            count: r.count,
            children: (r.children ?? []).map((c) => ({
              code: c.code,
              name: c.name,
              count: c.count,
            })),
          })),
        },
        fragments: [],
      };
    }
    case "expandLebenslage": {
      const ars = String(inv.arguments.ars ?? "");
      const code = String(inv.arguments.code ?? "");
      const tree = await getLebenslagen(ars);
      const node = findLebenslageByCode(tree, code);
      if (!node) {
        return {
          llmView: { error: `Lebenslage ${code} nicht gefunden` },
          fragments: [],
        };
      }
      // Nur den expandierten Knoten selbst als Fragment — Kinder sind nur
      // Navigationshilfe fuer den LLM (im llmView), landen nicht in der UI.
      const fragments: Fragment[] = [lebenslageToFragment(node)];
      return {
        llmView: {
          code: node.code,
          name: node.name,
          count: node.count,
          comment: node.comment,
          children: (node.children ?? []).map((c) => ({
            code: c.code,
            name: c.name,
            count: c.count,
            hasChildren: (c.children ?? []).length > 0,
          })),
        },
        fragments,
      };
    }
    case "findServicesExpanded": {
      const ars = String(inv.arguments.ars ?? "");
      const rawQueries = Array.isArray(inv.arguments.queries)
        ? (inv.arguments.queries as unknown[])
        : [];
      const queries = rawQueries
        .map((q) => (typeof q === "string" ? q.trim() : ""))
        .filter((q): q is string => q.length >= 2)
        .slice(0, 6); // max 6 Varianten, Schutz gegen Ueberlauf
      const personalMatters = inv.arguments.personalMatters
        ? String(inv.arguments.personalMatters)
        : undefined;
      const size = typeof inv.arguments.size === "number"
        ? inv.arguments.size
        : 10;

      if (queries.length === 0 && !personalMatters) {
        return {
          llmView: { error: "Mindestens eine Query oder personalMatters noetig." },
          fragments: [],
        };
      }

      type Hit = { query: string; order: number; leistung: Leistung };
      const hits: Hit[] = [];
      // Falls queries leer: nur nach personalMatters filtern (single call).
      const qs = queries.length > 0 ? queries : [""];
      const results = await Promise.all(
        qs.map((q) =>
          findServices({
            ars,
            q: q || undefined,
            personalMatters,
            size,
            fuzzysearch: true,
          }).catch(() => ({ items: [], total: 0, facades: undefined })),
        ),
      );
      for (let i = 0; i < qs.length; i++) {
        const q = qs[i];
        results[i].items.forEach((it, idx) => {
          hits.push({ query: q, order: idx, leistung: it });
        });
      }

      // Union + Dedup + Rerank: IDs, die in mehreren Queries auftauchen,
      // ranken hoeher; innerhalb gleicher Queries nach PVOG-Reihenfolge.
      type Agg = {
        id: string;
        leistung: Hit["leistung"];
        matched: Set<string>;
        bestOrder: number;
      };
      const agg = new Map<string, Agg>();
      for (const h of hits) {
        const e = agg.get(h.leistung.id);
        if (e) {
          e.matched.add(h.query);
          e.bestOrder = Math.min(e.bestOrder, h.order);
        } else {
          agg.set(h.leistung.id, {
            id: h.leistung.id,
            leistung: h.leistung,
            matched: new Set([h.query]),
            bestOrder: h.order,
          });
        }
      }
      const ranked = [...agg.values()].sort(
        (a, b) => b.matched.size - a.matched.size || a.bestOrder - b.bestOrder,
      );
      const top = ranked.slice(0, size);

      return {
        llmView: {
          queries: qs,
          totalPerQuery: results.map((r, i) => ({ q: qs[i], total: r.total })),
          items: top.map((a) => ({
            id: a.id,
            name: a.leistung.name,
            teaser: stripHtml(a.leistung.teaser),
            matchedBy: [...a.matched].filter((x) => x !== ""),
            organisationIds: a.leistung.organisationIds ?? [],
          })),
        },
        fragments: top.map((a) => leistungToFragment(a.leistung)),
      };
    }
    case "findServices": {
      const ars = String(inv.arguments.ars ?? "");
      const q = inv.arguments.q ? String(inv.arguments.q) : undefined;
      const pm = inv.arguments.personalMatters
        ? String(inv.arguments.personalMatters)
        : undefined;
      const size = typeof inv.arguments.size === "number"
        ? inv.arguments.size
        : 10;
      const r = await findServices({
        ars,
        q,
        personalMatters: pm,
        size,
      });
      return {
        llmView: {
          total: r.total,
          items: r.items.map((l) => ({
            id: l.id,
            name: l.name,
            teaser: stripHtml(l.teaser),
            organisationIds: l.organisationIds ?? [],
          })),
        },
        fragments: r.items.map(leistungToFragment),
      };
    }
    case "getServiceDetail": {
      const ars = String(inv.arguments.ars ?? "");
      const id = String(inv.arguments.id ?? "");
      const det = await getServiceDetail(ars, id);
      const fragments: Fragment[] = [leistungToFragment(det)];
      for (const form of det.forms ?? []) {
        fragments.push(formularToFragment(form, det.id));
      }
      // Onlinedienste aus den Links als eigene Fragments emittieren.
      for (const link of det.onlineServiceLinks ?? []) {
        if (link?.id && typeof link.id === "string") {
          const name = typeof link.title === "string" ? link.title : `Online-Dienst ${link.id}`;
          fragments.push({
            type: "onlinedienst",
            id: link.id,
            title: name,
            teaser: typeof link.uri === "string" ? link.uri : undefined,
            relations: { services: [det.id] },
            raw: { id: link.id, name, links: link.uri ? [{ uri: link.uri }] : undefined },
          });
        }
      }
      // Auto-Fetch: Organisationseinheiten + Kontaktpersonen parallel.
      // So muss der LLM getOrganisationWithContacts nicht explizit rufen —
      // die UI hat trotzdem immer Behoerde + Ansprechpartner.
      const orgIds = (det.organisationIds ?? []).slice(0, 3);
      const oes = await Promise.all(
        orgIds.map(async (oid) => {
          try {
            const oe = await getOrganisationJZuFi(oid);
            return { oid, oe };
          } catch {
            return null;
          }
        }),
      );
      for (const entry of oes) {
        if (!entry) continue;
        const { oid, oe } = entry;
        // WICHTIG: Die Fragment-ID muss dem String entsprechen, den die
        // Leistung in relations.organisations referenziert (mit Praefix).
        const base = organisationToFragment(oe);
        fragments.push({ ...base, id: oid });
        for (const kp of oe.kontaktperson ?? []) {
          fragments.push(kontaktpersonToFragment(kp, oid));
        }
      }
      return {
        llmView: {
          id: det.id,
          name: det.name,
          teaser: stripHtml(det.teaser),
          sections: (det.details ?? []).slice(0, 8).map((d) => ({
            title: d.title,
            text: stripHtml(d.text),
            category: d.xZufiCategory,
          })),
          forms: (det.forms ?? []).map((f) => ({
            id: f.id,
            name: f.name,
            uri: f.uri,
          })),
          onlineServices: (det.onlineServiceLinks ?? [])
            .map((l) => l?.id)
            .filter((x): x is string => typeof x === "string"),
          organisationIds: det.organisationIds ?? [],
        },
        fragments,
      };
    }
    case "getOrganisationWithContacts": {
      const id = String(inv.arguments.id ?? "");
      const oe = await getOrganisationJZuFi(id);
      const address = formatAnschrift(oe.anschrift?.[0]);
      const kontakt = parseErreichbarkeit(oe.erreichbarkeit);
      const contacts = (oe.kontaktperson ?? []).map((kp) => {
        const k = parseErreichbarkeit(kp.erreichbarkeit);
        return {
          id: kp.id.value,
          name: kontaktpersonDisplayName(kp),
          position: kp.position?.[0]?.value,
          email: k.email,
          phone: k.phone,
          mobile: k.mobile,
          fax: k.fax,
        };
      });
      const fragments: Fragment[] = [organisationToFragment(oe)];
      for (const kp of oe.kontaktperson ?? []) {
        fragments.push(kontaktpersonToFragment(kp, oe.id.value));
      }
      return {
        llmView: {
          id: oe.id.value,
          name:
            oe.name?.[0]?.name?.[0]?.value ??
            oe.name?.[0]?.kurzbezeichnung?.[0]?.value ??
            id,
          address,
          phone: kontakt.phone,
          email: kontakt.email,
          website: kontakt.website,
          contacts,
        },
        fragments,
      };
    }
    case "askUser": {
      // Pseudo-Tool: Fragen werden vom Agent-Loop aus den Args extrahiert.
      return {
        llmView: { acknowledged: true, note: "questions emitted to user" },
        fragments: [],
      };
    }
    case "markRelevant": {
      // Pseudo-Tool: keine PVOG-Abfrage, Agent liest ids aus inv.arguments.
      const ids = Array.isArray(inv.arguments.ids)
        ? (inv.arguments.ids as unknown[]).filter(
            (x): x is string => typeof x === "string",
          )
        : [];
      return {
        llmView: { acknowledged: true, count: ids.length },
        fragments: [],
      };
    }
    default:
      throw new Error(`Unbekanntes Tool: ${inv.name}`);
  }
}

// --- HTML-Strip (fuer Teaser/Detail-Text) ------------------------------

export function stripHtml(s: string | undefined): string | undefined {
  if (!s) return s;
  return s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}
