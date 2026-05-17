import { kontaktpersonDisplayName, pickI18n } from "./helpers.js";
import type {
  Formular,
  Fragment,
  Kontaktperson,
  Lebenslage,
  Leistung,
  Onlinedienst,
  OrganisationJZuFi,
  OrganisationV5,
  Ort,
} from "./types.js";

const BASE = "https://pvog.fitko.net/suchdienst/api";

// XZuFi Erreichbarkeits-Kanal-Codes (urn:de:xoev:codeliste:erreichbarkeit, Version 3)
export const KANAL_CODES: Record<string, string> = {
  "01": "E-Mail",
  "02": "Telefon",
  "03": "Mobil",
  "04": "Fax",
  "05": "De-Mail",
  "06": "Webseite",
  "07": "Online-ID",
};

type QueryParams = Record<string, string | number | boolean | undefined>;

async function get<T>(path: string, params: QueryParams = {}): Promise<T> {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === "") continue;
    url.searchParams.set(k, String(v));
  }
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(
      `PVOG ${res.status} ${path}: ${body.slice(0, 300)}`,
    );
  }
  return (await res.json()) as T;
}

// --- Orte ---------------------------------------------------------------

export async function resolveLocation(ort: string): Promise<Ort[]> {
  return get<Ort[]>("/v3/locations/details", { ort });
}

export type LocationSuggestion = { name: string; weight?: number };

export async function suggestLocations(
  q: string,
): Promise<LocationSuggestion[]> {
  return get<LocationSuggestion[]>("/v3/locations/suggestions", { q });
}

export async function locationByArs(ars: string): Promise<Ort[]> {
  return get<Ort[]>("/v3/locations/ars", { ars });
}

/** Geo-Reverse-Lookup: Lat/Lon -> Ort aus der PVOG-Datenbank. */
export async function reverseLocation(
  lat: number,
  lon: number,
): Promise<Ort[]> {
  return get<Ort[]>("/v2/locations/reverse", { lat, lon });
}

// --- Lebenslagen --------------------------------------------------------

export async function getLebenslagen(ars: string): Promise<Lebenslage[]> {
  return get<Lebenslage[]>(`/v1/personalmatters/${ars}`);
}

// --- Leistungen ---------------------------------------------------------

type LeistungenResponse = {
  serviceDescriptions: {
    content: Leistung[];
    totalElements: number;
    totalPages: number;
    numberOfElements: number;
  };
  facades?: { personalMatters?: unknown[] };
};

export type FindServicesOptions = {
  ars: string;
  q?: string;
  personalMatters?: string;
  page?: number;
  size?: number;
  facades?: boolean;
  fuzzysearch?: boolean;
  useArsHierarchy?: boolean;
};

export async function findServices(
  opts: FindServicesOptions,
): Promise<{ items: Leistung[]; total: number; facades?: unknown }> {
  // PVOG erzwingt size >= 5
  const size = Math.max(opts.size ?? 10, 5);
  const resp = await get<LeistungenResponse>(
    `/v7/servicedescriptions/${opts.ars}`,
    {
      q: opts.q,
      personalMatters: opts.personalMatters,
      page: opts.page,
      size,
      facades: opts.facades,
      fuzzysearch: opts.fuzzysearch,
      useArsHierarchy: opts.useArsHierarchy,
    },
  );
  return {
    items: resp.serviceDescriptions.content,
    total: resp.serviceDescriptions.totalElements,
    facades: resp.facades,
  };
}

export async function getServiceDetail(
  ars: string,
  id: string,
): Promise<Leistung> {
  return get<Leistung>(`/v5/servicedescriptions/${ars}/detail`, { q: id });
}

export async function getServiceSuggestions(
  ars: string,
  q: string,
): Promise<string[]> {
  return get<string[]>(`/v1/servicedescriptions/suggestions/${ars}`, { q });
}

// LeiKa-Endpoints liefern Spring-Pagination direkt auf Top-Level (ohne
// serviceDescriptions-Wrapper wie /v7).
type PagedLeistungen = {
  content: Leistung[];
  totalElements: number;
  totalPages: number;
  numberOfElements: number;
};

/** Leistungen anhand einer oder mehrerer LeiKa-IDs. */
export async function findServicesByLeikaId(opts: {
  leikaIds: string[];
  ars: string;
  q?: string;
  withOrgIds?: boolean;
  page?: number;
  size?: number;
  useArsHierarchy?: boolean;
}): Promise<{ items: Leistung[]; total: number }> {
  const size = Math.max(opts.size ?? 10, 5);
  const resp = await get<PagedLeistungen>(
    "/v3/servicedescriptions/leikaid",
    {
      leikaIds: opts.leikaIds.join(","),
      ars: opts.ars,
      q: opts.q,
      withOrgIds: opts.withOrgIds,
      page: opts.page,
      size,
      useArsHierarchy: opts.useArsHierarchy,
    },
  );
  return { items: resp.content, total: resp.totalElements };
}

/** Leistungen entlang einer LeiKa-Hierarchie (Taxonomie-Navigation). */
export async function findServicesByLeikaHierarchy(opts: {
  leikaIds: string[];
  ars: string;
  page?: number;
  size?: number;
  ignoreLeikaTypes?: string;
}): Promise<{ items: Leistung[]; total: number }> {
  const size = Math.max(opts.size ?? 10, 5);
  const resp = await get<PagedLeistungen>(
    "/v2/servicedescriptions/leikahierarchy",
    {
      leikaIds: opts.leikaIds.join(","),
      ars: opts.ars,
      page: opts.page,
      size,
      ignoreLeikaTypes: opts.ignoreLeikaTypes,
    },
  );
  return { items: resp.content, total: resp.totalElements };
}

export async function getServicesCsv(ars: string): Promise<string> {
  const url = new URL(BASE + "/v5/servicedescriptions/csv");
  url.searchParams.set("ars", ars);
  // PVOG deklariert application/octet-stream — kein text/csv Accept-Header.
  const res = await fetch(url, { headers: { accept: "application/octet-stream" } });
  if (!res.ok) {
    throw new Error(`PVOG ${res.status} csv: ${await res.text()}`);
  }
  return res.text();
}

// --- Onlinedienste ------------------------------------------------------

type OnlinedienstListResponse = {
  nextPageToken?: string;
  hits: number;
  totalHits: number;
  onlineservices: Onlinedienst[];
};

export async function getOnlinedienste(
  ars: string,
  opts: { size?: number; pageToken?: string } = {},
): Promise<OnlinedienstListResponse> {
  return get<OnlinedienstListResponse>("/v1beta2/onlineservices", {
    ars,
    size: opts.size,
    pageToken: opts.pageToken,
  });
}

export async function getOnlinedienstDetail(
  id: string,
): Promise<Onlinedienst> {
  return get<Onlinedienst>("/v2/onlineservices/detail", { q: id });
}

/** Organisationseinheiten, die einen Onlinedienst anbieten (Rueckbezug). */
export async function getOrganisationsForOnlinedienst(
  odId: string,
): Promise<unknown[]> {
  return get<unknown[]>(`/v1beta1/onlineservices/${odId}/organisations`);
}

// --- Organisationseinheiten --------------------------------------------

export async function getOrganisation(
  id: string,
  ars?: string,
): Promise<OrganisationV5> {
  return get<OrganisationV5>("/v5/organisationunits/detail", {
    q: id,
    ars,
  });
}

// Rohes XZuFi-Dokument — einzige Quelle fuer Kontaktpersonen.
export async function getOrganisationJZuFi(
  id: string,
): Promise<OrganisationJZuFi> {
  return get<OrganisationJZuFi>("/v1/organisationunits/jzufi", { q: id });
}

/** Titel/Rollen/Kriterien aller OEs, die fuer eine Leistung in einem ARS zustaendig sind. */
export async function getOrganisationTitles(
  ars: string,
  lbId: string,
): Promise<unknown> {
  return get("/v2/organisationunits/titles", { ars, lbId });
}

/** Alle ARS, an denen eine OE eine bestimmte LeiKa-Leistung anbietet. */
export async function getArsForOrganisation(
  oeId: string,
  leikaId: string,
): Promise<string[]> {
  return get<string[]>(`/v1/organisationunits/${oeId}/ars`, { leikaId });
}

// --- Statistik ---------------------------------------------------------

export type ClientStats = {
  timestamp: string;
  stateServices: Record<string, unknown>;
  stateStatistics: Array<{
    ars: string;
    lbs?: number;
    ods?: number;
    oes?: number;
    sps?: number;
  }>;
};

export async function getClientStats(): Promise<ClientStats> {
  return get<ClientStats>("/v2/client-stats");
}

// --- Fragment-Mapping --------------------------------------------------

export function leistungToFragment(l: Leistung): Fragment<Leistung> {
  const onlineServices = (l.onlineServiceLinks ?? [])
    .map((x) => x?.id)
    .filter((id): id is string => typeof id === "string");
  return {
    type: "leistung",
    id: l.id,
    title: l.name,
    teaser: l.teaser,
    relations: {
      organisations: l.organisationIds,
      personalMatters: (l.personalMatters ?? []).map((p) => p.code),
      onlineServices,
      forms: (l.forms ?? []).map((f) => f.id),
    },
    raw: l,
  };
}

export function formularToFragment(
  f: Formular,
  parentLeistungId?: string,
): Fragment<Formular> {
  return {
    type: "formular",
    id: f.id,
    title: f.name,
    teaser: f.uri,
    relations: parentLeistungId ? { services: [parentLeistungId] } : undefined,
    raw: f,
  };
}

export function lebenslageToFragment(ll: Lebenslage): Fragment<Lebenslage> {
  return {
    type: "lebenslage",
    id: ll.code,
    title: ll.name,
    teaser: ll.comment,
    raw: ll,
  };
}

export function onlinedienstToFragment(
  od: Onlinedienst,
): Fragment<Onlinedienst> {
  return { type: "onlinedienst", id: od.id, title: od.name, raw: od };
}

export function organisationToFragment(
  oe: OrganisationJZuFi,
): Fragment<OrganisationJZuFi> {
  const idStr = oe.id.value;
  const title =
    pickI18n(oe.name?.[0]?.name) ??
    pickI18n(oe.name?.[0]?.kurzbezeichnung) ??
    idStr;
  const contacts = (oe.kontaktperson ?? []).map((k) => k.id.value);
  return {
    type: "organisation",
    id: idStr,
    title,
    relations: { contacts },
    raw: oe,
  };
}

export function kontaktpersonToFragment(
  kp: Kontaktperson,
  oeId: string,
): Fragment<Kontaktperson> {
  return {
    type: "kontaktperson",
    id: kp.id.value,
    title: kontaktpersonDisplayName(kp),
    teaser: pickI18n(kp.position),
    relations: { organisations: [oeId] },
    raw: kp,
  };
}
