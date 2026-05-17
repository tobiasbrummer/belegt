# Handoff: Verwaltung finden — Mobile Redesign

## Overview

UX-Redesign des mobilen Flows für ein kommunales Verwaltungsportal ("Verwaltung finden", Kolibri/KERN-inspiriert). Der Bundle deckt **drei mobile Screens + einen klickbaren Durchstich** ab:

1. **Suche** — LLM-gestützte Freitextsuche mit Vorschlägen
2. **Ergebnisliste** — gefilterte Treffer mit Lebenslagen-Kontext und Kurzbeschreibungen
3. **Vollansicht einer Leistung** — mit KI-Zusammenfassung, Fußnoten zu den Originalquellen, direkten Aktionen und Kontakt

Desktop-Designs existieren im Projekt, sind für diesen Handoff aber **explizit nicht im Scope** — nur die mobilen Screens werden implementiert.

## About the Design Files

Die Dateien in diesem Bundle sind **Design-Referenzen, prototypisiert in HTML + React (inline via Babel)**. Sie zeigen Look, Layout, Microcopy und Interaktionsverhalten — sie sind **kein Production-Code zum 1:1-Übernehmen**.

**Aufgabe**: Die Mobile-Designs im Ziel-Codebase (bestehende React/Vue/Svelte-App — oder bei Greenfield: die passendste Technologie) nachbauen und dabei die dortigen Patterns, Komponentenbibliotheken und Accessibility-Standards nutzen. Die Tokens in `tokens.json` / `tokens.css` sind die verbindliche Quelle für Farben, Radien, Spacing und Typografie.

## Fidelity

**High-fidelity** — alle Farben, Typografie, Spacing-Werte, Interaktions- und Hover-/Tap-Zustände sind final. Pixel-genauer Nachbau ist das Ziel. WCAG AA ist bei allen Farbpaaren eingehalten (siehe Kommentare in `prototype/components/tokens.jsx`).

## Design Tokens

Siehe `tokens.json` (strukturiert) und `tokens.css` (CSS Custom Properties). Finale, freigegebene Werte:

| Token | Wert | Anmerkung |
|---|---|---|
| `color.page.bg` | `#f6f5f4` | Warmes Neutralgrau, Seitenhintergrund |
| `color.primary` | `#19795a` | Grün, für CTAs, aktive Pills, Fortschritt |
| `color.accent.ink` | `#c66c3b` | Orange-Ocker — Amts-/Lebenslagen-Kontext |
| `color.accent.bg` | `#f6e1d4` | Hintergrund der Lebenslagen-Karte |
| `radius.{sm,md,lg}` | `0 / 0 / 0` | Scharfe Ecken — **bewusste Designentscheidung**, auch Pills |
| `shadow.card` | `0 3px 12px rgba(17,21,28,.12)` | Cards, Pop-Elemente |
| `font.sans` | System-Stack | `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif` |

## Screens

### Screen 1 — Suche (`MobileSearch`)

**Zweck**: Einstiegspunkt für die Suche nach einer Verwaltungsleistung in Alltagssprache.

**Layout (Viewport 402 × 874)**:
- Vertikal gestapelt, voller Viewport-Hintergrund = `--color-bg`
- **Header-Bereich** (oberes Drittel): kleiner Label-Badge „Stadt Heilbronn · Behördenservice" (uppercase, `--color-primary`, `typography.label`), darunter große Überschrift „Was müssen Sie erledigen?" (`typography.screenTitle`).
- **Untertitel** (14 px, `--color-ink-muted`, lineHeight 1.5): Erklärt, dass Nutzer:innen in Alltagssprache beschreiben können.
- **Suchfeld**: volle Breite minus 16 px Rand links/rechts, Höhe ≈ 56 px, `--color-surface` Hintergrund, 1 px Border `--color-border`, `radius: 0`. Links Lupen-Icon, rechts „→"-Button in `--color-primary`.
- **Vorschlags-Liste**: darunter ~5 Chips/Zeilen mit häufigen Suchen (`Gewerbe anmelden`, `Wohnsitz ummelden`, `Personalausweis beantragen`, `Bauantrag`, `Eheschließung anmelden`). Jeder als tappbare Zeile mit 44 px Höhe.

**Interaktion**:
- Tap auf Vorschlag → befüllt Suchfeld und reicht `onSubmit(query)` weiter.
- Tap auf Submit-Button mit nicht-leerer Eingabe → `onSubmit(query)`.
- Leere Submission wird ignoriert.

### Screen 2 — Ergebnisliste (`MobileResults`)

**Zweck**: Trefferübersicht zur Suchanfrage, in Lebenslage eingebettet.

**Layout**:
- **Sticky Header** (oben, `backdrop-filter: blur(10px)`, Hintergrund = `rgba(var(--color-bg-rgb), 0.92)`): Zurück-Chevron, Suchfeld mit aktueller Query (editierbar).
- **Lebenslage-Karte** (16 px Padding, Hintergrund `--color-accent-bg`, Border `--color-accent-border`): Label „Lebenslage" (uppercase), Titel („Selbstständig machen"), Erklärungstext, „Alle N Leistungen dieser Lebenslage"-Link in `--color-accent-ink`.
- **Ergebnis-Meta-Zeile**: „N Leistungen zu Ihrer Suche" + 4 horizontal scrollbare Filter-Pills (Alle / Online / Formular / Stadt HN). Aktive Pille = `--color-primary` solid, weiß; inaktive = weiß + Border.
- **Ergebnis-Karten** (jeweils volle Breite, `radius: 0`, Border `--color-border`, 14 px Padding, weißer Hintergrund):
  - Titel der Leistung (`typography.sectionTitle`)
  - Kurzbeschreibung (2 Zeilen max, ellipsis)
  - Meta-Badges in einer Zeile: Behörde, Gebühr, Bearbeitungszeit, Online-Verfügbarkeit
- **Trennlinien** statt Schatten zwischen Karten.

**Interaktion**:
- Horizontal-Scroll auf Filter-Pills (Touch).
- Tap auf Pill filtert Liste live.
- Tap auf Ergebnis-Karte → `onOpen(row)`.
- Tap Zurück → `onBack()`.

### Screen 3 — Vollansicht mit KI-Zusammenfassung (`MobileDetail`)

**Zweck**: Nutzer:innen sollen binnen Sekunden verstehen, was die Leistung ist, was es kostet, wie es erledigt wird — und die KI-Zusammenfassung gegen Originalquellen verifizieren können.

**Layout**:
- **Sticky Header**: Zurück-Chevron, Titel der Leistung (gekürzt).
- **Meta-Zeile**: Chips für „Online möglich", „Formular verfügbar" (wenn zutreffend).
- **Titel + Primärdaten**: Große Überschrift, Gebühr (z. B. „47,00 € Gebühr"), Bearbeitungsdauer („5–10 Werktage").
- **Lebenslagen-/Zuständigkeits-Karte**: „ZUSTÄNDIG" + Behörde + Adresse + Öffnungszeiten. Icon-Buttons rechts: Telefon, weitere Details.
- **Direkt-erledigen-Liste**: Primäraktionen als tappbare Zeilen mit großem Icon:
  - „Online-Anmeldung" (EAP-Portal, BundID erforderlich)
  - „Formular ‚GewA 1‘" (PDF, zum Ausdrucken, 240 KB)
  Jeweils mit Pfeil rechts.
- **KI-Zusammenfassung**: Abschnitt „Kurz erklärt" mit 4–6 Sätzen, jeder Satz mit hochgestellten Fußnoten-Ziffern. Tap auf Fußnote scrollt zur Original-Textstelle weiter unten.
- **Original-Inhalt (`#src-<id>`)**: Die Quell-Absätze, auf die die KI-Zusammenfassung referenziert. Nach Tap auf Fußnote wird die entsprechende Stelle in die Mitte des Viewports gescrollt und für ~1,5 s mit `--color-accent-bg` hinterlegt.
- **Kontakt-Akkordeon**: Aufklappbare Kontakt-Sektion (Telefon, Mail, Adresse).

**Interaktion**:
- Tap auf Fußnote (im Zusammenfassungs-Text) → sanftes Scrollen zur Quellstelle, Highlight-Fade.
- Tap auf Kontakt-Karte → expandiert zu Telefon/Mail/Adresse.
- Tap auf Online-Anmeldung → öffnet externen Link (im Produktiv-Build).
- Die Fußnoten-Funktion ist das Kernversprechen: KI-generierte Texte müssen gegen Originale nachprüfbar sein.

### Klickbarer Flow (`MobileFlow`)

Kombiniert Screens 1 → 2 → 3 mit echter Navigation. Nützlich zum End-to-End-Testen der Interaktionen, NICHT zum 1:1-Porten (ist Prototyping-Wrapper).

## Interaktionen & Verhalten — Details

- **Tap-Hit-Areas**: Minimum 44 × 44 px.
- **Sticky Header** mit `backdrop-filter: blur(10px)` + semi-transparentem Hintergrund. Fallback für ältere Browser: solid Hintergrund.
- **Fußnoten-Scroll**: `scrollTo({ top, behavior: 'smooth' })` auf dem nächsten scrollbaren Ancestor. Highlight: 1,5 s `background: var(--color-accent-bg)` → fade out.
- **Filter-Pills**: Horizontal-Scroll ohne Scrollbar, Snap-Points an jedem Pill.
- **Focus-States**: `box-shadow: var(--shadow-focus)` auf allen interaktiven Elementen.

## State Management

- **MobileSearch**: `query: string` lokal. Submit reicht nach oben weiter.
- **MobileResults**: `activeFilter: 'alle' | 'online' | 'formular' | 'stadthn'`. Treffer werden lokal gefiltert (in Produktion: Backend-Query).
- **MobileDetail**: `footnoteUsed: boolean` (für Analytics), `contactOpen: boolean`.
- **MobileFlow**: `view: 'search' | 'results' | 'detail'`, `query: string`, `selected: Leistung | null` — sollte bei echtem Port durch Router-Navigation ersetzt werden (URLs: `/`, `/suche?q=...`, `/leistung/:id`).

## Assets

Keine Bildassets. Alle Icons sind inline-SVG in `prototype/components/mobile-b.jsx` (ca. 20 Glyphen). Der iOS-Frame (`ios-frame.jsx`) ist ein Prototyping-Wrapper (Device-Bezel, Status-Bar, Keyboard) — beim echten Port **weglassen**; ist nur für den Design-Canvas.

## Mock-Daten

`prototype/components/data.jsx` — 15 Leistungen mit realistischen Feldern:
- `id, title, kurzbeschreibung, onlineEnabled, gebuehr, dauer, behoerde, lebenslage, sections[]`

Für den echten Port: diese Felder müssen vom Backend kommen. Die KI-Zusammenfassung (`LLM_SUMMARY` in `mobile-b.jsx`) und die Original-Quell-Absätze (`ORIGINAL_CONTENT`) müssen ebenfalls pro Leistung bereitstehen — die Fußnoten-Referenzen (`refs: ['q1', 'q2']`) verweisen per ID auf die Original-Absätze.

## Dateien in diesem Bundle

```
design_handoff_verwaltung_mobil/
├── README.md                       ← diese Datei
├── tokens.json                     ← finale Design-Tokens (strukturiert)
├── tokens.css                      ← finale Design-Tokens als CSS Custom Properties
└── prototype/
    ├── Verwaltung finden Mobile.html   ← Einstiegspunkt (4 iOS-Frames nebeneinander)
    ├── ios-frame.jsx                   ← Prototyping-Wrapper (NICHT porten)
    └── components/
        ├── tokens.jsx                  ← Original-Tokens im Prototyp (Referenz)
        ├── data.jsx                    ← Mock-Leistungen (15 Stück)
        └── mobile-b.jsx                ← alle 4 Screens + Flow
```

## Empfehlung für Claude Code

1. **Tokens zuerst**: `tokens.css` ins Root-Stylesheet des Zielprojekts aufnehmen, oder in das dortige Token-System übersetzen.
2. **Primitives bauen**: `MetaBadge`, `Footnote`, `ContactCard`, Chip/Pill, Icon-Library (~20 Icons aus `mobile-b.jsx`).
3. **Screens portieren**: In Reihenfolge Screen 1 → 2 → 3. Für jeden Screen die Layout-Spec aus dieser README + den JSX-Quellcode in `mobile-b.jsx` als Referenz nutzen.
4. **Router statt Flow-State**: `MobileFlow` ist Prototyping-Wrapper; im Produktivbuild durch echte Routen ersetzen.
5. **Backend-Kontrakt absprechen**: Die KI-Zusammenfassung mit Fußnoten-Refs braucht ein Datenmodell (siehe `LLM_SUMMARY` + `ORIGINAL_CONTENT` in `mobile-b.jsx`).
6. **Radii bleiben auf 0** — bitte nicht „zurückrunden", um es freundlicher aussehen zu lassen. Ist Designintention.
