import { useEffect, useMemo, useState } from "react";
import type {
  Fragment,
  Formular,
  Kontaktperson,
  Leistung,
  Onlinedienst,
  OrganisationJZuFi,
} from "../lib/types";
import { formatAnschrift, kontaktpersonDisplayName, parseErreichbarkeit } from "../lib/helpers";
import {
  extractDauer,
  extractKosten,
  extractZustaendig,
  hasFormular,
  hasOnlinedienst,
} from "../lib-mobile/extract";
import { useExplain, type Segment } from "../lib-mobile/useExplain";
import type { Chunk } from "../lib-explain/chunks";
import type { Location } from "./LocationPicker";

type SourceGroup = { title: string; icon: string; chunks: Chunk[] };

// Section-Title → FontAwesome-Icon. Keys werden case-insensitive auf
// startsWith gematcht. Default: info-circle.
const SECTION_ICON: Array<[RegExp, string]> = [
  [/^beschreibung/i, "fa-info-circle"],
  [/^voraussetzung/i, "fa-circle-check"],
  [/^verfahren/i, "fa-list-ol"],
  [/^kosten/i, "fa-coins"],
  [/^bearbeitungs/i, "fa-clock"],
  [/^frist/i, "fa-hourglass-half"],
  [/^unterlag/i, "fa-folder"],
  [/^hinweis/i, "fa-circle-exclamation"],
  [/^rechtsgrund/i, "fa-scale-balanced"],
  [/^rechtsbehelf/i, "fa-gavel"],
  [/^ansprechpartner/i, "fa-user"],
  [/^zustaendigkeit|^zuständigkeit/i, "fa-building"],
  [/^online/i, "fa-cloud"],
  [/^formular/i, "fa-file-lines"],
  [/^synonym/i, "fa-tags"],
];
function iconForSection(title: string): string {
  for (const [re, icon] of SECTION_ICON) if (re.test(title)) return icon;
  return "fa-circle-info";
}

function buildSourceGroups(leistung: Fragment<Leistung>, chunks: Chunk[]): SourceGroup[] {
  const order: string[] = [];
  const groups = new Map<string, Chunk[]>();
  const push = (title: string, c: Chunk) => {
    if (!groups.has(title)) {
      groups.set(title, []);
      order.push(title);
    }
    groups.get(title)!.push(c);
  };
  const details = leistung.raw?.details ?? [];
  for (const c of chunks) {
    if (c.id.endsWith(".title")) continue;
    let title = "Weitere Informationen";
    if (c.field === "teaser" || c.field === "description") {
      title = "Beschreibung";
    } else if (c.field?.startsWith("details[")) {
      const m = c.field.match(/details\[(\d+)\]/);
      const idx = m ? Number(m[1]) : -1;
      title = (idx >= 0 ? details[idx]?.title : null) ?? "Weitere Informationen";
    } else if (c.field === "synonyms") {
      title = "Synonyme";
    } else if (c.sourceFragmentType === "organisation") {
      title = "Zuständigkeit";
    } else if (c.sourceFragmentType === "kontaktperson") {
      title = "Ansprechpartner";
    } else if (c.sourceFragmentType === "formular") {
      title = "Formulare";
    } else if (c.sourceFragmentType === "onlinedienst") {
      title = "Online-Dienste";
    }
    push(title, c);
  }
  return order.map((t) => ({ title: t, icon: iconForSection(t), chunks: groups.get(t)! }));
}

function buildRefMap(segments: Segment[]): Map<string, number> {
  const map = new Map<string, number>();
  let n = 0;
  for (const seg of segments) {
    for (const ref of seg.refs) if (!map.has(ref)) map.set(ref, ++n);
  }
  return map;
}

// Ein Absatz pro referenziertem Chunk; nicht-referenzierte Chunks werden
// an den vorherigen Absatz angehaengt. Leading-Chunks ohne Ref landen in
// einem vorgesetzten Intro-Absatz ohne Nummer.
type SourcePara = { firstChunkId: string | null; num?: number; text: string };
function buildParagraphs(chunks: Chunk[], refMap: Map<string, number>): SourcePara[] {
  const paras: SourcePara[] = [];
  let current: SourcePara = { firstChunkId: null, text: "" };
  paras.push(current);
  for (const c of chunks) {
    const num = refMap.get(c.id);
    if (num !== undefined) {
      if (current.text.length === 0 && current.firstChunkId === null) {
        current.firstChunkId = c.id;
        current.num = num;
        current.text = c.text;
      } else {
        current = { firstChunkId: c.id, num, text: c.text };
        paras.push(current);
      }
    } else {
      current.text = current.text ? `${current.text} ${c.text}` : c.text;
    }
  }
  return paras.filter((p) => p.text.length > 0);
}

function chunkToGroupTitle(groups: SourceGroup[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const g of groups) for (const c of g.chunks) map.set(c.id, g.title);
  return map;
}

function scrollToSource(chunkId: string) {
  const el = document.getElementById(`md-src-${chunkId}`);
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  el.classList.add("md-src-flash");
  window.setTimeout(() => el.classList.remove("md-src-flash"), 1600);
}

function scrollToTop() {
  const el = document.getElementById("md-summary-top");
  if (el) el.scrollIntoView({ block: "start", behavior: "smooth" });
}

// Nominatim-Geocoding mit in-memory Cache. Liefert lat/lon oder null.
const geocodeCache = new Map<string, { lat: number; lon: number } | null>();
async function geocode(address: string): Promise<{ lat: number; lon: number } | null> {
  if (geocodeCache.has(address)) return geocodeCache.get(address)!;
  try {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(address)}&format=json&limit=1&countrycodes=de`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ lat: string; lon: string }>;
    if (!data[0]) {
      geocodeCache.set(address, null);
      return null;
    }
    const out = { lat: Number(data[0].lat), lon: Number(data[0].lon) };
    geocodeCache.set(address, out);
    return out;
  } catch {
    return null;
  }
}

export function MobileDetail({
  leistung,
  allFragments,
  location,
  onBack,
}: {
  leistung: Fragment<Leistung>;
  allFragments: Fragment[];
  location: Location;
  onBack: () => void;
}) {
  const raw = leistung.raw as Leistung;
  const explain = useExplain(leistung, allFragments);
  const [footnoteUsed, setFootnoteUsed] = useState(false);
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());
  const [contactOpen, setContactOpen] = useState(false);

  const refMap = useMemo(() => buildRefMap(explain.segments), [explain.segments]);
  const sourceGroups = useMemo(
    () => buildSourceGroups(leistung, explain.chunks),
    [leistung, explain.chunks],
  );
  const chunkToGroup = useMemo(() => chunkToGroupTitle(sourceGroups), [sourceGroups]);

  const kosten = extractKosten(raw);
  const dauer = extractDauer(raw);
  const online = hasOnlinedienst(raw);
  const formular = hasFormular(raw);
  const zust = extractZustaendig(leistung, allFragments);
  const orgRaw = (zust?.raw ?? null) as OrganisationJZuFi | null;
  const anschrift = orgRaw?.anschrift?.[0];
  const erreich = parseErreichbarkeit(orgRaw?.erreichbarkeit);
  const kontakte = orgRaw?.kontaktperson ?? [];
  const formulare = (raw.forms ?? []) as Formular[];
  const onlineLinks = raw.onlineServiceLinks ?? [];
  const cityShort = location.name.split(",")[0];
  const addressLine = anschrift ? formatAnschrift(anschrift) : "";

  const handleFootnote = (chunkId: string) => {
    const groupTitle = chunkToGroup.get(chunkId);
    if (groupTitle) setOpenGroups((s) => new Set(s).add(groupTitle));
    setFootnoteUsed(true);
    requestAnimationFrame(() => {
      window.setTimeout(() => scrollToSource(chunkId), 60);
    });
  };
  const backToSummary = () => {
    scrollToTop();
    setTimeout(() => setFootnoteUsed(false), 600);
  };
  const toggleGroup = (title: string) => {
    setOpenGroups((s) => {
      const next = new Set(s);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  };

  return (
    <div className="md-screen">
      <div className="md-header">
        <button type="button" className="mr-back" onClick={onBack}>
          <i className="fa-solid fa-arrow-left" aria-hidden="true" />
          <span>Zurück</span>
        </button>
        <div className="mr-city" aria-label="Ort">
          <i className="fa-solid fa-location-dot" aria-hidden="true" />
          <span>{cityShort}</span>
        </div>
      </div>

      <div className="md-title-block" id="md-summary-top">
        {(online || formular) && (
          <div className="md-badges">
            {online && (
              <span className="mr-meta-badge">
                <i className="fa-solid fa-cloud" aria-hidden="true" /> Online möglich
              </span>
            )}
            {formular && (
              <span className="mr-meta-badge">
                <i className="fa-solid fa-file-lines" aria-hidden="true" /> Formular
              </span>
            )}
          </div>
        )}
        <h1 className="md-title">{leistung.title}</h1>
        {(kosten || dauer) && (
          <div className="md-meta-row">
            {dauer && (
              <span><i className="fa-solid fa-clock" aria-hidden="true" /> {dauer}</span>
            )}
            {kosten && (
              <span><i className="fa-solid fa-coins" aria-hidden="true" /> {kosten}</span>
            )}
          </div>
        )}
      </div>

      {orgRaw && (
        <section className="md-section">
          <ContactCard
            org={orgRaw}
            title={zust?.title ?? "Zuständig"}
            anschrift={addressLine}
            phone={erreich.phone}
            email={erreich.email}
            website={erreich.website}
            kontakte={kontakte}
            isOpen={contactOpen}
            onToggle={() => setContactOpen((v) => !v)}
          />
        </section>
      )}

      {(online || formular) && (
        <section className="md-section">
          <div className="md-section-eyebrow">Direkt erledigen</div>
          <div className="md-direct">
            {onlineLinks.map((od, i) => {
              const odFragment = allFragments.find(
                (f) => f.type === "onlinedienst" && f.id === od.id,
              ) as Fragment<Onlinedienst> | undefined;
              return (
                <a
                  key={od.id ?? i}
                  href={od.uri}
                  target="_blank"
                  rel="noreferrer"
                  className="md-direct-row"
                >
                  <div className="md-direct-icon md-direct-icon-primary">
                    <i className="fa-solid fa-cloud" aria-hidden="true" />
                  </div>
                  <div className="md-direct-text">
                    <div className="md-direct-title">{od.title ?? odFragment?.title ?? "Online-Dienst"}</div>
                    <div className="md-direct-sub">Online erledigen</div>
                  </div>
                  <i className="fa-solid fa-arrow-up-right-from-square md-direct-chev" aria-hidden="true" />
                </a>
              );
            })}
            {formulare.map((f) => (
              <a
                key={f.id}
                href={f.uri}
                target="_blank"
                rel="noreferrer"
                className="md-direct-row"
              >
                <div className="md-direct-icon">
                  <i className="fa-solid fa-file-lines" aria-hidden="true" />
                </div>
                <div className="md-direct-text">
                  <div className="md-direct-title">{f.name}</div>
                  <div className="md-direct-sub">PDF · zum Ausdrucken</div>
                </div>
                <i className="fa-solid fa-arrow-up-right-from-square md-direct-chev" aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>
      )}

      <section className="md-section">
        <div className="md-summary-card">
          <div className="md-summary-eyebrow">
            <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" />
            <span>KI-Zusammenfassung</span>
          </div>
          {explain.status === "loading" && explain.segments.length === 0 && (
            <div className="md-summary-loading">Erstelle Erklärung…</div>
          )}
          {explain.status === "error" && (
            <div className="md-summary-error">Fehler: {explain.error}</div>
          )}
          {explain.segments.length > 0 && (
            <div className="md-summary-body">
              {explain.segments.map((seg, i) => {
                const isBullet = /^[-*]\s+/.test(seg.text);
                const cleanText = isBullet ? seg.text.replace(/^[-*]\s+/, "") : seg.text;
                const seenNums = new Set<number>();
                const refs = seg.refs
                  .map((r) => ({ id: r, n: refMap.get(r) }))
                  .filter((x): x is { id: string; n: number } => {
                    if (x.n === undefined || seenNums.has(x.n)) return false;
                    seenNums.add(x.n);
                    return true;
                  });
                const content = (
                  <>
                    {cleanText}
                    {refs.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        className="md-footnote"
                        title={`Quelle ${r.n} anzeigen`}
                        onClick={() => handleFootnote(r.id)}
                      >
                        {r.n}
                      </button>
                    ))}
                  </>
                );
                return isBullet ? (
                  <ul key={i} className="md-summary-bullets"><li>{content}</li></ul>
                ) : (
                  <p key={i} className="md-summary-p">{content}</p>
                );
              })}
            </div>
          )}
          <div className="md-summary-hint">Die Fußnoten springen zum amtlichen Originaltext unten.</div>
        </div>
      </section>

      {sourceGroups.length > 0 && (
        <>
          <div className="md-divider">
            <span>Amtliche Informationen</span>
          </div>
          <section className="md-section md-sources">
            {sourceGroups.map((g) => {
              const isOpen = openGroups.has(g.title);
              return (
                <div key={g.title} className="md-source-group">
                  <button
                    type="button"
                    className="md-source-head"
                    onClick={() => toggleGroup(g.title)}
                    aria-expanded={isOpen}
                  >
                    <i className={`fa-solid ${g.icon} md-source-head-icon`} aria-hidden="true" />
                    <span className="md-source-head-title">{g.title}</span>
                    <i
                      className={`fa-solid fa-chevron-down md-source-chev${isOpen ? " is-open" : ""}`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="md-source-content">
                      {buildParagraphs(g.chunks, refMap).map((p, i) => (
                        <div
                          key={p.firstChunkId ?? `intro-${i}`}
                          id={p.firstChunkId ? `md-src-${p.firstChunkId}` : undefined}
                          className={"md-src-row" + (p.num ? "" : " md-src-row-intro")}
                        >
                          {p.num !== undefined ? (
                            <div className="md-src-num">{p.num}</div>
                          ) : null}
                          <div className="md-src-text">{p.text}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            <div className="md-source-footer">
              Quelle: PVOG · Stand: aktuell
            </div>
          </section>
        </>
      )}

      {footnoteUsed && (
        <button
          type="button"
          className="md-fab"
          onClick={backToSummary}
        >
          <i className="fa-solid fa-arrow-up" aria-hidden="true" /> Zur Zusammenfassung
        </button>
      )}
    </div>
  );
}

function ContactCard({
  org,
  title,
  anschrift,
  phone,
  email,
  website,
  kontakte,
  isOpen,
  onToggle,
}: {
  org: OrganisationJZuFi;
  title: string;
  anschrift: string;
  phone?: string;
  email?: string;
  website?: string;
  kontakte: Kontaktperson[];
  isOpen: boolean;
  onToggle: () => void;
}) {
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [mapStatus, setMapStatus] = useState<"idle" | "loading" | "ready" | "fail">("idle");

  useEffect(() => {
    if (!isOpen || mapStatus !== "idle" || !anschrift) return;
    setMapStatus("loading");
    void geocode(anschrift).then((c) => {
      if (c) {
        setCoords(c);
        setMapStatus("ready");
      } else {
        setMapStatus("fail");
      }
    });
  }, [isOpen, anschrift, mapStatus]);

  const subtitle = anschrift ? anschrift.split(",")[0] : "";
  void org;

  return (
    <div className="md-contact-card">
      <button
        type="button"
        className="md-contact-head"
        onClick={onToggle}
        aria-expanded={isOpen}
      >
        <div className="md-contact-avatar">
          <i className="fa-solid fa-building" aria-hidden="true" />
        </div>
        <div className="md-contact-head-text">
          <div className="md-contact-eyebrow">Zuständig</div>
          <div className="md-contact-title">{title}</div>
          {subtitle && <div className="md-contact-subtitle">{subtitle}</div>}
        </div>
        <div className="md-contact-actions">
          {phone && (
            <a
              href={`tel:${phone}`}
              className="md-contact-iconbtn"
              onClick={(e) => e.stopPropagation()}
              aria-label="Anrufen"
            >
              <i className="fa-solid fa-phone" aria-hidden="true" />
            </a>
          )}
          <span className={"md-contact-chev" + (isOpen ? " is-open" : "")}>
            <i className="fa-solid fa-chevron-down" aria-hidden="true" />
          </span>
        </div>
      </button>
      {isOpen && (
        <div className="md-contact-body">
          <div className="md-contact-map">
            {mapStatus === "loading" && <div className="md-map-placeholder">Karte wird geladen …</div>}
            {mapStatus === "ready" && coords && (
              <iframe
                title="Karte"
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${coords.lon - 0.005},${coords.lat - 0.003},${coords.lon + 0.005},${coords.lat + 0.003}&layer=mapnik&marker=${coords.lat},${coords.lon}`}
                loading="lazy"
              />
            )}
            {mapStatus === "fail" && (
              <a
                className="md-map-placeholder md-map-link"
                href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(anschrift)}`}
                target="_blank"
                rel="noreferrer"
              >
                Karte extern öffnen
              </a>
            )}
          </div>
          {anschrift && (
            <div className="md-contact-text">
              <b>{title}</b>
              <br />
              {anschrift}
            </div>
          )}
          <div className="md-contact-buttons">
            {phone && (
              <a className="md-contact-btn" href={`tel:${phone}`}>
                <i className="fa-solid fa-phone" aria-hidden="true" /> Anrufen
              </a>
            )}
            {email && (
              <a className="md-contact-btn" href={`mailto:${email}`}>
                <i className="fa-solid fa-envelope" aria-hidden="true" /> E-Mail
              </a>
            )}
            {website && (
              <a className="md-contact-btn" href={website} target="_blank" rel="noreferrer">
                <i className="fa-solid fa-globe" aria-hidden="true" /> Webseite
              </a>
            )}
          </div>
          {kontakte.length > 0 && (
            <div className="md-contact-people">
              <div className="md-contact-people-label">Ansprechpartner</div>
              {kontakte.slice(0, 4).map((kp) => {
                const k = parseErreichbarkeit(kp.erreichbarkeit);
                return (
                  <div key={kp.id.value} className="md-contact-person">
                    <div className="md-cp-name">{kontaktpersonDisplayName(kp)}</div>
                    {(k.phone || k.email) && (
                      <div className="md-cp-contact">
                        {k.phone && <a href={`tel:${k.phone}`}>{k.phone}</a>}
                        {k.email && <a href={`mailto:${k.email}`}>{k.email}</a>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
