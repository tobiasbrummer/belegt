// PVOG data shapes — mirrors the observed JSON structure, no validation.
// For stricter runtime validation, add zod schemas later.

export type I18n = { value: string; languageCode: string };

export type Erreichbarkeit = {
  kanal: { code: string; listURI?: string; listVersionID?: string };
  kennung: string;
};

export type Anschrift = {
  typ?: { code: string; listURI?: string; listVersionID?: string };
  strasse?: string;
  hausnummer?: string;
  postleitzahl?: string;
  ort?: string;
};

export type Ort = {
  ars: string;
  arsFederalstate?: string;
  name: string;
  gemeinde?: string;
  plz?: string;
};

export type Lebenslage = {
  code: string;
  name: string;
  count?: number;
  comment?: string;
  children?: Lebenslage[];
};

export type Leistung = {
  id: string;
  name: string;
  description?: string;
  teaser?: string;
  leikakeys?: string[];
  ars?: string[];
  arsFederalstate?: string[];
  synonyms?: string[];
  organisationIds?: string[];
  addressees?: string[];
  languageCode?: string;
  availableLanguages?: string[];
  onlineServiceLinks?: Array<{
    id?: string;
    uri?: string;
    title?: string;
    [k: string]: unknown;
  }>;
  personalMatters?: Lebenslage[];
  typing?: Array<{ code: string; name: string }>;
  details?: Array<{
    "@type"?: string;
    title?: string;
    text?: string;
    code?: string;
    xZufiCategory?: string;
    [k: string]: unknown;
  }>;
  forms?: Formular[];
  sdgInformation?: unknown[];
  sourcePortals?: Array<{ title: string; uri: string; replace?: boolean }>;
  validFrom?: string;
  validTo?: string;
  lastUpdate?: string;
  externalLastUpdate?: string;
  timestamp?: string;
};

export type Onlinedienst = {
  id: string;
  name: string;
  links?: unknown[];
  serviceDescriptions?: unknown[];
};

// Formular (XZuFi-Typ .FO.) — meist PDF-Download, eingebettet in Leistung.forms.
export type Formular = {
  id: string;
  name: string;
  uri?: string;
};

export type Kontaktperson = {
  id: { value: string; schemeAgencyID?: string };
  anrede?: I18n[];
  vorname?: string;
  familienname: string;
  position?: I18n[];
  raum?: string;
  anschrift?: Anschrift[];
  erreichbarkeit?: Erreichbarkeit[];
};

// OE via /v5/organisationunits/detail — kuratierte REST-Response.
// `employees` ist hier systematisch leer; fuer Kontaktpersonen JZuFi nutzen.
export type OrganisationV5 = {
  id: string | { value: string; schemeAgencyID?: string };
  title?: { name?: string } | string;
  role?: { code?: string; name?: string };
  location?: {
    urls?: unknown[];
    information?: unknown[];
    addresses?: Anschrift[];
    communications?: Erreichbarkeit[];
  };
  additionalInformation?: unknown[];
  bankAccounts?: unknown[];
  internetAddresses?: Array<{ uri?: string; title?: string }>;
  communicationSystems?: unknown[];
  employees?: Kontaktperson[];
  nestedForms?: unknown[];
  languages?: string[];
  languageComplete?: Record<string, unknown>;
  lastUpdate?: string;
};

// OE via /v1/organisationunits/jzufi — rohes XZuFi-Dokument mit kontaktperson.
export type OrganisationJZuFi = {
  id: { value: string; schemeAgencyID?: string };
  externeOrganisationseinheitsermittlung?: boolean;
  name?: Array<{ name?: I18n[]; kurzbezeichnung?: I18n[] }>;
  anschrift?: Anschrift[];
  erreichbarkeit?: Erreichbarkeit[];
  sprachversion?: unknown[];
  kontaktperson?: Kontaktperson[];
};

// Normalisiertes UI-/LLM-Fragment — gemeinsamer Shape fuer alle Typen.
export type FragmentType =
  | "leistung"
  | "lebenslage"
  | "onlinedienst"
  | "organisation"
  | "kontaktperson"
  | "formular";

export interface Fragment<T = unknown> {
  type: FragmentType;
  id: string;
  title: string;
  teaser?: string;
  relations?: {
    services?: string[];
    organisations?: string[];
    onlineServices?: string[];
    personalMatters?: string[];
    contacts?: string[];
    forms?: string[];
  };
  raw: T;
}
