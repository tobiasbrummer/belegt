import { useMemo, useState } from "react";
import { KolDrawer, KolButton } from "@public-ui/react-v19";
import type { Fragment, Lebenslage, Leistung } from "../lib/types";
import {
  extractDauer,
  extractKosten,
  extractKurzbeschreibung,
  extractZustaendig,
  hasFormular,
  hasOnlinedienst,
} from "../lib-mobile/extract";
import { useLebenslagenFallback } from "../lib-mobile/useLebenslagenFallback";
import { LocationPicker, type Location } from "./LocationPicker";

type Filter = "alle" | "online" | "formular";

function pickPrimaryLebenslage(
  lls: Fragment<Lebenslage>[],
  leistungen: Fragment<Leistung>[],
): Fragment<Lebenslage> | null {
  if (lls.length === 0) return null;
  if (lls.length === 1) return lls[0];
  const hits = new Map<string, number>();
  for (const l of leistungen) {
    for (const pm of l.relations?.personalMatters ?? []) {
      hits.set(pm, (hits.get(pm) ?? 0) + 1);
    }
  }
  const sorted = [...lls].sort((a, b) => {
    const ha = hits.get(a.id) ?? 0;
    const hb = hits.get(b.id) ?? 0;
    if (ha !== hb) return hb - ha;
    const ca = (a.raw as Lebenslage).count ?? Number.MAX_SAFE_INTEGER;
    const cb = (b.raw as Lebenslage).count ?? Number.MAX_SAFE_INTEGER;
    return ca - cb;
  });
  return sorted[0];
}

// Threshold fuer Score-Filter — alles unter diesem Wert wird in der
// Trefferliste ausgeblendet (Agent bewertet jede Leistung 1-5 in markRelevant).
const SCORE_THRESHOLD = 3;

export function MobileResults({
  query,
  location,
  onLocationChange,
  fragments,
  relevantIds,
  relevantScores,
  loading,
  error,
  onBack,
  onOpen,
}: {
  query: string;
  location: Location;
  onLocationChange: (loc: Location) => void;
  fragments: Fragment[];
  relevantIds: Set<string>;
  relevantScores: Map<string, number>;
  loading: boolean;
  error: string;
  onBack: () => void;
  onOpen: (l: Fragment<Leistung>) => void;
}) {
  const [filter, setFilter] = useState<Filter>("alle");
  const [locOpen, setLocOpen] = useState(false);

  const lebenslagen = fragments.filter(
    (f) => f.type === "lebenslage",
  ) as Fragment<Lebenslage>[];
  const allLeistungen = fragments.filter(
    (f) => f.type === "leistung",
  ) as Fragment<Leistung>[];

  // Wenn der Agent Scores geliefert hat: nur Leistungen mit Score >= Threshold
  // anzeigen, sortiert nach Score absteigend. Sonst: Reihenfolge "markRelevant
  // zuerst, Rest dahinter" wie frueher (Backwards-Compat).
  const orderedLeistungen = useMemo(() => {
    if (relevantScores.size > 0) {
      return allLeistungen
        .filter((l) => (relevantScores.get(l.id) ?? 0) >= SCORE_THRESHOLD)
        .sort(
          (a, b) => (relevantScores.get(b.id) ?? 0) - (relevantScores.get(a.id) ?? 0),
        );
    }
    if (relevantIds.size === 0) return allLeistungen;
    const rel = allLeistungen.filter((l) => relevantIds.has(l.id));
    const rest = allLeistungen.filter((l) => !relevantIds.has(l.id));
    return [...rel, ...rest];
  }, [allLeistungen, relevantIds, relevantScores]);

  const filtered = useMemo(() => {
    if (filter === "online") return orderedLeistungen.filter((l) => hasOnlinedienst(l.raw as Leistung));
    if (filter === "formular") return orderedLeistungen.filter((l) => hasFormular(l.raw as Leistung));
    return orderedLeistungen;
  }, [orderedLeistungen, filter]);

  const counts = useMemo(
    () => ({
      alle: orderedLeistungen.length,
      online: orderedLeistungen.filter((l) => hasOnlinedienst(l.raw as Leistung)).length,
      formular: orderedLeistungen.filter((l) => hasFormular(l.raw as Leistung)).length,
    }),
    [orderedLeistungen],
  );

  const synthLebenslage = useLebenslagenFallback(fragments, location.ars);
  const primaryLebenslage =
    pickPrimaryLebenslage(lebenslagen, allLeistungen) ?? synthLebenslage;
  const cityShort = location.name.split(",")[0];

  return (
    <div className="mr-screen">
      <div className="mr-header">
        <button
          type="button"
          className="mr-back"
          onClick={onBack}
        >
          <i className="fa-solid fa-arrow-left" aria-hidden="true" />
          <span>Zurück</span>
        </button>
        <button
          type="button"
          className="mr-city"
          onClick={() => setLocOpen(true)}
          aria-label="Ort wechseln"
        >
          <i className="fa-solid fa-location-dot" aria-hidden="true" />
          <span>{cityShort}</span>
        </button>
      </div>

      {primaryLebenslage && (
        <div className="mr-lebenslage-wrap">
          <div className="mr-lebenslage">
            <div className="mr-ll-eyebrow">
              <i className="fa-solid fa-folder-open" aria-hidden="true" />
              Lebenslage
            </div>
            <div className="mr-ll-title">{primaryLebenslage.title}</div>
            {primaryLebenslage.teaser && (
              <p className="mr-ll-text">
                {primaryLebenslage.teaser.slice(0, 240)}
                {primaryLebenslage.teaser.length > 240 ? "…" : ""}
              </p>
            )}
            <div className="mr-ll-action">
              <KolButton
                _label={
                  (primaryLebenslage.raw as Lebenslage).count
                    ? `Alle ${(primaryLebenslage.raw as Lebenslage).count} Leistungen anzeigen`
                    : "Alle Leistungen dieser Lebenslage"
                }
                _variant="ghost"
                _icons={{ right: "fa-solid fa-arrow-right" }}
                _on={{
                  onClick: () => {
                    /* Phase 4: alle Leistungen der Lebenslage laden (ohne LLM-Auswahl) */
                  },
                }}
              />
            </div>
          </div>
        </div>
      )}

      <div className="mr-meta">
        <span>
          <b>{counts.alle} Leistungen</b> für „{query}"
        </span>
        {loading && <i className="fa-solid fa-spinner fa-spin mr-spin" aria-hidden="true" />}
      </div>

      {error && <div className="mr-error">{error}</div>}

      <div className="mr-pills" role="tablist">
        <FilterPill label="Alle" n={counts.alle} active={filter === "alle"} onClick={() => setFilter("alle")} />
        {counts.online > 0 && (
          <FilterPill label="Online" n={counts.online} active={filter === "online"} onClick={() => setFilter("online")} />
        )}
        {counts.formular > 0 && (
          <FilterPill label="Formular" n={counts.formular} active={filter === "formular"} onClick={() => setFilter("formular")} />
        )}
      </div>

      <div className="mr-cards">
        {filtered.map((l, i) => (
          <ResultCard
            key={l.id}
            leistung={l}
            allFragments={fragments}
            isTopHit={i === 0 && filter === "alle"}
            onOpen={() => onOpen(l)}
          />
        ))}
        {filtered.length === 0 && !loading && (
          <div className="mr-empty">Keine Treffer.</div>
        )}
      </div>

      <KolDrawer
        _label="Ort wählen"
        _align="bottom"
        _hasCloser
        _open={locOpen}
        _on={{ onClose: () => setLocOpen(false) }}
      >
        <div className="ms-loc-dialog">
          <LocationPicker
            value={location}
            onChange={(v) => {
              onLocationChange(v);
              setLocOpen(false);
            }}
          />
        </div>
      </KolDrawer>
    </div>
  );
}

function FilterPill({
  label,
  n,
  active,
  onClick,
}: {
  label: string;
  n: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={"mr-pill" + (active ? " is-active" : "")}
      onClick={onClick}
      role="tab"
      aria-selected={active}
    >
      {label}
      <span className="mr-pill-n">{n}</span>
    </button>
  );
}

function ResultCard({
  leistung,
  allFragments,
  isTopHit,
  onOpen,
}: {
  leistung: Fragment<Leistung>;
  allFragments: Fragment[];
  isTopHit: boolean;
  onOpen: () => void;
}) {
  const raw = leistung.raw as Leistung;
  const kosten = extractKosten(raw);
  const dauer = extractDauer(raw);
  const zust = extractZustaendig(leistung, allFragments);
  const kurz = extractKurzbeschreibung(raw);
  const online = hasOnlinedienst(raw);
  const formular = hasFormular(raw);
  const showBadges = isTopHit || online || formular;

  return (
    <button
      type="button"
      className={"mr-card" + (isTopHit ? " is-top" : "")}
      onClick={onOpen}
    >
      {showBadges && (
        <div className="mr-card-badges">
          {isTopHit && (
            <span className="mr-meta-badge mr-badge-top">
              <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" /> KI-Empfehlung
            </span>
          )}
          {online && (
            <span className="mr-meta-badge">
              <i className="fa-solid fa-cloud" aria-hidden="true" /> Online
            </span>
          )}
          {formular && (
            <span className="mr-meta-badge">
              <i className="fa-solid fa-file-lines" aria-hidden="true" /> Formular
            </span>
          )}
        </div>
      )}
      <div className="mr-card-title">{leistung.title}</div>
      {kurz && <div className="mr-card-teaser">{kurz}</div>}
      {(dauer || kosten) && (
        <div className="mr-card-meta">
          {dauer && (
            <span><i className="fa-solid fa-clock" aria-hidden="true" /> {dauer}</span>
          )}
          {kosten && (
            <span><i className="fa-solid fa-coins" aria-hidden="true" /> {kosten}</span>
          )}
        </div>
      )}
      {zust && (
        <div className="mr-card-meta mr-card-meta-org">
          <span><i className="fa-solid fa-building" aria-hidden="true" /> {zust.title}</span>
        </div>
      )}
      <i className="fa-solid fa-chevron-right mr-card-chev" aria-hidden="true" />
    </button>
  );
}
