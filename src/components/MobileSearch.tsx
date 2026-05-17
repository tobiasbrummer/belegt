import { useState } from "react";
import { KolInputText, KolButton, KolDrawer } from "@public-ui/react-v19";
import { LocationPicker, type Location } from "./LocationPicker";

const SUGGESTIONS = [
  "Gewerbe anmelden",
  "Wohnsitz ummelden",
  "Personalausweis beantragen",
  "Bauantrag",
  "Eheschließung anmelden",
];

function extractInputValue(e: Event, v?: unknown): string {
  if (typeof v === "string") return v;
  const detail = (e as CustomEvent<{ value?: unknown }>).detail;
  if (detail && typeof detail === "object" && typeof detail.value === "string") {
    return detail.value;
  }
  const target = e.target as HTMLInputElement | null;
  if (target && typeof target.value === "string") return target.value;
  return "";
}

export function MobileSearch({
  location,
  onLocationChange,
  onSubmit,
}: {
  location: Location | null;
  onLocationChange: (loc: Location) => void;
  onSubmit: (query: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [locOpen, setLocOpen] = useState(false);

  const submit = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
  };

  return (
    <div className="ms-screen">
      <div className="ms-inner">
        <div className="ms-eyebrow">Stadt {location?.name.split(",")[0] ?? "Heilbronn"}</div>
        <h1 className="ms-title">Was möchten Sie erledigen?</h1>
        <p className="ms-sub">Beschreiben Sie Ihr Anliegen — wir finden die passende Leistung.</p>

        <div className="ms-card">
          <button
            type="button"
            className="ms-loc-row"
            onClick={() => setLocOpen(true)}
            aria-label="Ort ändern"
          >
            <i className="fa-solid fa-location-dot" aria-hidden="true" />
            <span className="ms-loc-label">Ort</span>
            <span className="ms-loc-value">{location?.name ?? "Wird ermittelt…"}</span>
            <span className="ms-loc-action">ändern</span>
          </button>

          <form
            className="ms-input-row"
            onSubmit={(e) => {
              e.preventDefault();
              submit(query);
            }}
          >
            <div className="ms-input-wrap">
              <KolInputText
                _label="Anliegen"
                _hideLabel
                _placeholder="z.B. Gewerbe anmelden"
                _value={query}
                _on={{
                  onInput: (e: Event, v?: unknown) => setQuery(extractInputValue(e, v)),
                  onChange: (e: Event, v?: unknown) => setQuery(extractInputValue(e, v)),
                }}
              />
            </div>
            <KolButton
              _label="Suchen"
              _hideLabel
              _disabled={!query.trim()}
              _variant="primary"
              _icons={{ left: "fa-solid fa-arrow-right" }}
              _on={{ onClick: () => submit(query) }}
            />
          </form>
        </div>

        <div className="ms-hint">
          <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" />
          <span>KI-unterstützte Suche — versteht auch Alltagssprache.</span>
        </div>

        <div className="ms-section-label">Häufig gesucht</div>
        <ul className="ms-suggestions">
          {SUGGESTIONS.map((s) => (
            <li key={s}>
              <button type="button" className="ms-suggestion" onClick={() => submit(s)}>
                <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
                <span className="ms-suggestion-text">{s}</span>
                <i className="fa-solid fa-chevron-right ms-suggestion-chev" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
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
