// Mobile B-Redesign: Suche (LLM) → Ergebnisliste → Vollansicht mit Zusammenfassung + Fußnoten
const TM = window.TOKENS;

// Icons (mobile-sized)
function MI({ name, size = 18, color = 'currentColor' }) {
  const s = { width: size, height: size, flexShrink: 0 };
  const p = {
    search: <><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></>,
    close: <path d="M4 4l8 8M12 4l-8 8"/>,
    chev: <path d="M6 4l4 4-4 4"/>,
    chevDown: <path d="M4 6l4 4 4-4"/>,
    back: <path d="M10 4l-4 4 4 4"/>,
    arrow: <><path d="M3 8h10"/><path d="M9 4l4 4-4 4"/></>,
    arrowUp: <><path d="M8 13V3"/><path d="M4 7l4-4 4 4"/></>,
    sparkle: <><path d="M8 2v4M8 10v4M2 8h4M10 8h4"/><path d="M4.5 4.5l1.5 1.5M10 10l1.5 1.5M4.5 11.5L6 10M10 6l1.5-1.5"/></>,
    online: <><rect x="2" y="3" width="12" height="9" rx="1"/><path d="M6 14h4M5.5 12h5"/></>,
    clock: <><circle cx="8" cy="8" r="6.5"/><path d="M8 4v4l2.5 2"/></>,
    euro: <><circle cx="8" cy="8" r="6.5"/><path d="M11 5.5c-.8-.6-1.8-1-2.7-1-1.8 0-3.3 1.6-3.3 3.5S6.5 11.5 8.3 11.5c.9 0 1.9-.4 2.7-1M4 7.2h5M4 8.8h5"/></>,
    office: <><path d="M3 13V4h6v9M9 13V7h4v6M3 13h12"/></>,
    location: <><path d="M8 1.5a4 4 0 0 1 4 4c0 3-4 7.5-4 7.5S4 8.5 4 5.5a4 4 0 0 1 4-4z"/><circle cx="8" cy="5.5" r="1.3"/></>,
    doc: <><path d="M4 2h6l2 2v10H4z"/><path d="M10 2v2h2"/></>,
    phone: <path d="M3 3l2.5-.5 1.5 3-1.5 1.5c.5 1 2 2.5 3 3l1.5-1.5 3 1.5L12.5 13c-4 .5-10-5.5-9.5-10z"/>,
    mail: <><rect x="2" y="3" width="12" height="10" rx="1"/><path d="M2 5l6 4 6-4"/></>,
    map: <><path d="M2 4l4-1 4 1 4-1v10l-4 1-4-1-4 1z"/><path d="M6 3v10M10 4v10"/></>,
    folder: <path d="M2 5a1 1 0 0 1 1-1h4l2 2h4a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z"/>,
    book: <path d="M4 2h8v12l-4-3-4 3z"/>,
    check: <path d="M3 8l3 3 7-7"/>,
    share: <><circle cx="4" cy="8" r="2"/><circle cx="12" cy="4" r="2"/><circle cx="12" cy="12" r="2"/><path d="M6 7l4-2M6 9l4 2"/></>,
    help: <><circle cx="8" cy="8" r="6.5"/><path d="M6 6c0-1 1-2 2-2s2 1 2 2-2 1.5-2 3M8 11v.5"/></>,
    more: <><circle cx="4" cy="8" r="1.3"/><circle cx="8" cy="8" r="1.3"/><circle cx="12" cy="8" r="1.3"/></>,
    mic: <><rect x="6" y="2" width="4" height="8" rx="2"/><path d="M4 8a4 4 0 0 0 8 0M8 12v2"/></>,
    lebenslage: <><path d="M8 2v12M2 8h12"/><circle cx="8" cy="8" r="6"/></>,
  };
  return <svg viewBox="0 0 16 16" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" style={s}>{p[name]}</svg>;
}

const ORIGINAL_CONTENT = [
  { id: 'q1', section: 'Beschreibung', text: 'Wenn Sie einen stehenden Gewerbebetrieb beginnen, müssen Sie dies anmelden. Ein stehender Betrieb liegt vor, wenn Sie eine feste Betriebsstätte haben, von der aus Sie arbeiten.' },
  { id: 'q2', section: 'Beschreibung', text: 'Das ist beispielsweise der Fall, wenn Sie einen neuen Betrieb errichten, einen bestehenden übernehmen oder Ihr Unternehmen in eine andere Rechtsform umwandeln.' },
  { id: 'q3', section: 'Voraussetzungen', text: 'Wichtig ist, dass Sie Ihr Gewerbe genau zum Zeitpunkt des Betriebsbeginns anmelden. Ein Identitätsnachweis ist erforderlich.' },
  { id: 'q4', section: 'Verfahrensablauf', text: 'Sie können die Anmeldung persönlich, per Post, Fax oder online über das Netzwerk einheitlicher Ansprechpartner erledigen.' },
  { id: 'q5', section: 'Unterlagen', text: 'Für eine persönliche oder schriftliche Anmeldung benötigen Sie das Formular „GewA 1" sowie einen Identitätsnachweis.' },
  { id: 'q6', section: 'Kosten', text: 'Die Gebühr für die Anmeldung beträgt 47,00 Euro. Zahlung bar oder per EC-Karte möglich.' },
  { id: 'q7', section: 'Hinweise', text: 'Bitte beachten Sie, dass bei verspäteter Anzeige eine Geldbuße verhängt werden kann.' },
  { id: 'q8', section: 'Hinweise', text: 'Falls Sie ein erlaubnispflichtiges Gewerbe planen, gelten zudem zusätzliche Anforderungen.' },
  { id: 'q9', section: 'Bearbeitungsdauer', text: 'Die Bearbeitungsdauer beträgt in der Regel 5 bis 10 Werktage.' },
  { id: 'q10', section: 'Rechtsgrundlagen', text: '§ 14 Gewerbeordnung (GewO), § 55c GewO.' },
  { id: 'q11', section: 'Rechtsbehelf', text: 'Gegen den Bescheid kann Widerspruch eingelegt oder Klage vor dem Verwaltungsgericht erhoben werden.' },
  { id: 'q12', section: 'Ansprechpartner', text: 'Gewerbe- und Bestattungswesen, Lohtorstraße 21, 74072 Heilbronn. Sprechzeiten: Mo–Fr 8:00–12:00 Uhr.' },
];

const LLM_SUMMARY = [
  { text: 'Die Gewerbeanmeldung ist Pflicht, sobald Sie einen stehenden Betrieb beginnen', refs: ['q1'] },
  { text: ' — etwa bei Neugründung, Übernahme oder Wechsel der Rechtsform', refs: ['q2'] },
  { text: '. Sie benötigen das Formular „GewA 1" und einen Identitätsnachweis', refs: ['q5'] },
  { text: ' und zahlen eine Gebühr von 47 €', refs: ['q6'] },
  { text: '. Die Bearbeitung dauert 5–10 Werktage', refs: ['q9'] },
  { text: '. Erledigen können Sie die Anmeldung online, persönlich oder per Post', refs: ['q4'] },
  { text: '. Wichtig: Melden Sie direkt zum Betriebsbeginn an — verspätete Anmeldung kann mit einer Geldbuße geahndet werden', refs: ['q3', 'q7'] },
  { text: '.', refs: [] },
];

const NEXT_STEPS = [
  { t: 'Checkliste: Identitätsnachweis, GewA 1, 47 € Gebühr', refs: ['q5', 'q6'] },
  { t: 'Online-Anmeldung über das EAP-Netzwerk starten', refs: ['q4'] },
  { t: 'Oder: Termin beim Gewerbeamt Heilbronn buchen', refs: ['q12'] },
];

// Lebenslage — Kontext-Text für die Übersicht der Ergebnisse
const LEBENSLAGE = {
  title: 'Selbstständig machen',
  text: 'Sie möchten ein Unternehmen gründen oder sich selbstständig machen. Hier finden Sie alle Leistungen rund um Anmeldung, Genehmigungen und erste Schritte.',
  count: 18,
};

// Welche Leistungen haben Formulare? (ergänzend zu onlineEnabled)
const HAS_FORMULAR = { 'gewerbe-anmelden': true, 'gewerbe-ummelden': true, 'handwerk-eintrag': true };

// Find the nearest scrollable ancestor (handles iOS-frame's inner scroll div)
function findScroller(el) {
  let node = el && el.parentElement;
  while (node && node !== document.body) {
    const cs = getComputedStyle(node);
    if (/(auto|scroll)/.test(cs.overflowY) && node.scrollHeight > node.clientHeight) return node;
    node = node.parentElement;
  }
  return null;
}

function scrollToQ(id) {
  const el = document.getElementById('src-' + id);
  if (!el) return;
  const scroller = findScroller(el);
  if (scroller) {
    const elRect = el.getBoundingClientRect();
    const scRect = scroller.getBoundingClientRect();
    const top = scroller.scrollTop + (elRect.top - scRect.top) - 70;
    scroller.scrollTo({ top, behavior: 'smooth' });
  }
  el.style.transition = 'background .2s';
  el.style.background = '#fff3b8';
  setTimeout(() => { el.style.background = ''; }, 1800);
}

function scrollToTop() {
  const el = document.getElementById('summary-top');
  if (!el) return;
  const scroller = findScroller(el);
  if (scroller) scroller.scrollTo({ top: 0, behavior: 'smooth' });
}

function Footnote({ n, onClick }) {
  return (
    <sup onClick={onClick} style={{
      display: 'inline-block', background: TM.color.primary, color: '#fff',
      borderRadius: 3, padding: '1px 4px', fontSize: 10, fontWeight: 700,
      cursor: 'pointer', marginLeft: 2, lineHeight: 1.2, verticalAlign: 'super',
      fontFamily: TM.font.sans,
    }}>{n}</sup>
  );
}

// Kleiner neutraler Meta-Badge (grau) — WCAG AA
function MetaBadge({ children, icon }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      background: TM.color.surfaceAlt, color: TM.color.inkMuted,
      border: `1px solid ${TM.color.border}`, borderRadius: 4,
      padding: '3px 8px', fontSize: 12, fontWeight: 600,
      fontFamily: TM.font.sans, whiteSpace: 'nowrap',
    }}>
      {icon}{children}
    </span>
  );
}

// ═══════════════════════════════════════════════════════════════
// SCREEN 1 — SEARCH / HOME
// ═══════════════════════════════════════════════════════════════
function MobileSearch({ onSubmit }) {
  const [q, setQ] = React.useState('');
  const suggestions = ['Gewerbe anmelden', 'Wohnsitz ummelden', 'Personalausweis beantragen', 'Bauantrag', 'Eheschließung anmelden'];
  return (
    <div style={{ background: TM.color.bg, minHeight: '100%', paddingTop: 60, paddingBottom: 40, fontFamily: TM.font.sans }}>
      <div style={{ padding: '0 20px' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: TM.color.primary, letterSpacing: 0.9, textTransform: 'uppercase', marginBottom: 10 }}>
          Stadt Heilbronn
        </div>
        <h1 style={{ fontSize: 30, fontWeight: 700, letterSpacing: -0.6, margin: '0 0 10px', lineHeight: 1.12, color: TM.color.ink }}>
          Was möchten Sie erledigen?
        </h1>
        <p style={{ fontSize: 15, color: TM.color.inkMuted, margin: '0 0 22px', lineHeight: 1.5 }}>
          Beschreiben Sie Ihr Anliegen — wir finden die passende Leistung.
        </p>

        <form onSubmit={(e) => { e.preventDefault(); onSubmit(q || 'Gewerbe anmelden'); }}
          style={{
            background: '#fff', border: `1px solid ${TM.color.border}`, borderRadius: 10,
            boxShadow: '0 2px 10px rgba(17,21,28,.06)', padding: 4,
          }}>
          <div style={{ display: 'flex', alignItems: 'center', padding: '10px 14px', borderBottom: `1px solid ${TM.color.divider}` }}>
            <MI name="location" size={15} color={TM.color.inkMuted} />
            <span style={{ fontSize: 12, color: TM.color.inkMuted, margin: '0 10px 0 8px' }}>Ort</span>
            <span style={{ fontSize: 14, fontWeight: 600, flex: 1, color: TM.color.ink }}>Heilbronn, Neckar</span>
            <span style={{ fontSize: 12, color: TM.color.primary, fontWeight: 600 }}>ändern</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', padding: '4px 4px 4px 14px' }}>
            <MI name="search" size={17} color={TM.color.inkSubtle} />
            <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="z.B. Gewerbe anmelden"
              style={{ flex: 1, border: 'none', outline: 'none', fontSize: 16, padding: '14px 10px',
                fontFamily: TM.font.sans, background: 'transparent', minWidth: 0 }} />
            <button type="submit" style={{
              width: 40, height: 40, borderRadius: 10, background: TM.color.primary, color: '#fff',
              border: 'none', display: 'grid', placeItems: 'center', cursor: 'pointer', flexShrink: 0,
            }}><MI name="arrow" size={16} color="#fff" /></button>
          </div>
        </form>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 18, padding: '10px 14px', background: TM.color.primarySoft, borderRadius: 10 }}>
          <MI name="sparkle" size={14} color={TM.color.primary} />
          <div style={{ fontSize: 12, color: TM.color.primary, lineHeight: 1.4, fontWeight: 500 }}>
            KI-unterstützte Suche — versteht auch Alltagssprache.
          </div>
        </div>

        <div style={{ fontSize: 11, fontWeight: 700, color: TM.color.inkSubtle, letterSpacing: 0.8, textTransform: 'uppercase', marginTop: 28, marginBottom: 12 }}>
          Häufig gesucht
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {suggestions.map((s) => (
            <button key={s} onClick={() => onSubmit(s)} style={{
              background: '#fff', border: `1px solid ${TM.color.border}`, borderRadius: 10,
              padding: '14px 16px', fontSize: 15, color: TM.color.ink, textAlign: 'left',
              fontFamily: TM.font.sans, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10,
            }}>
              <MI name="search" size={14} color={TM.color.inkSubtle} />
              <span style={{ flex: 1 }}>{s}</span>
              <MI name="chev" size={14} color={TM.color.inkSubtle} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// SCREEN 2 — RESULTS
// ═══════════════════════════════════════════════════════════════
function MobileResults({ query, onBack, onOpen }) {
  const rows = window.MOCK_LEISTUNGEN;
  return (
    <div style={{ background: TM.color.bg, minHeight: '100%', paddingBottom: 40, fontFamily: TM.font.sans }}>
      {/* Sticky search header */}
      <div style={{
        position: 'sticky', top: 0, background: 'rgba(247,245,240,.92)',
        backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
        padding: '52px 16px 12px', zIndex: 10, borderBottom: `1px solid ${TM.color.divider}`,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button onClick={onBack} style={{
            width: 36, height: 36, borderRadius: 10, border: `1px solid ${TM.color.border}`,
            background: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer', flexShrink: 0,
          }}><MI name="back" size={15} color={TM.color.ink} /></button>
          <div style={{
            flex: 1, display: 'flex', alignItems: 'center', background: '#fff',
            border: `1px solid ${TM.color.border}`, borderRadius: 10, padding: '0 12px', height: 36,
          }}>
            <MI name="search" size={14} color={TM.color.inkSubtle} />
            <div style={{ fontSize: 14, color: TM.color.ink, marginLeft: 10, flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{query}</div>
          </div>
        </div>
      </div>

      {/* Lebenslage-Kontext-Karte — warmer Amts-Ochre, ohne linken Akzentstreifen */}
      <div style={{ padding: '14px 16px 0' }}>
        <div style={{
          background: TM.color.behoerdeBg, border: `1px solid ${TM.color.behoerdeBorder}`, borderRadius: 8,
          padding: '14px 16px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <MI name="folder" size={14} color={TM.color.behoerdeInk} />
            <div style={{ fontSize: 12, fontWeight: 700, color: TM.color.behoerdeInk, letterSpacing: 0.8, textTransform: 'uppercase' }}>
              Lebenslage
            </div>
          </div>
          <div style={{ fontSize: 17, fontWeight: 700, color: TM.color.ink, marginBottom: 6, letterSpacing: -0.2 }}>
            {LEBENSLAGE.title}
          </div>
          <div style={{ fontSize: 14, color: TM.color.ink, lineHeight: 1.5, marginBottom: 12 }}>
            {LEBENSLAGE.text}
          </div>
          <button style={{
            background: 'transparent', border: 'none', color: TM.color.behoerdeInk, fontWeight: 700, fontSize: 14,
            fontFamily: TM.font.sans, cursor: 'pointer', padding: 0,
            display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'underline', textUnderlineOffset: 3,
          }}>
            Alle {LEBENSLAGE.count} Leistungen dieser Lebenslage <MI name="chev" size={13} color={TM.color.behoerdeInk} />
          </button>
        </div>
      </div>

      <div style={{ padding: '18px 20px 0' }}>
        <div style={{ fontSize: 13, color: TM.color.inkMuted, marginBottom: 14 }}>
          <b style={{ color: TM.color.ink }}>{rows.length} Leistungen</b> zu Ihrer Suche
        </div>

        {/* Filter pills */}
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 14, marginLeft: -20, paddingLeft: 20, marginRight: -20, paddingRight: 20 }}>
          {[
            { l: 'Alle', n: 5, active: true },
            { l: 'Online', n: 2 },
            { l: 'Formular', n: 3 },
            { l: 'Stadt HN', n: 2 },
            { l: 'Kammern', n: 2 },
          ].map((f) => (
            <button key={f.l} style={{
              flexShrink: 0, background: f.active ? TM.color.primary : '#fff',
              color: f.active ? '#fff' : TM.color.ink,
              border: `1px solid ${f.active ? TM.color.primary : TM.color.border}`,
              borderRadius: 999, padding: '7px 13px', fontSize: 13, fontWeight: 600,
              cursor: 'pointer', fontFamily: TM.font.sans,
            }}>{f.l} <span style={{ opacity: .7, fontWeight: 500, marginLeft: 4 }}>{f.n}</span></button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {rows.map((r) => {
            const hasFormular = HAS_FORMULAR[r.id];
            return (
              <button key={r.id} onClick={() => onOpen(r)} style={{
                display: 'block', width: '100%', textAlign: 'left', position: 'relative',
                background: '#fff',
                border: r.top ? `2px solid ${TM.color.primary}` : `1px solid ${TM.color.border}`,
                borderRadius: 8, padding: r.top ? '13px 15px' : '14px 16px', cursor: 'pointer', fontFamily: TM.font.sans,
                boxShadow: r.top ? '0 4px 12px rgba(11,42,91,.14)' : 'none',
              }}>
                {/* Badges-Zeile: Top-Treffer mit KI-Stil, sonst neutral-grau */}
                {(r.top || r.onlineEnabled || hasFormular) && (
                  <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    {r.top && (
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5,
                        background: TM.color.primarySoft, color: TM.color.primary,
                        border: `1px solid #b7c4da`,
                        borderRadius: 4, padding: '3px 9px', fontSize: 12, fontWeight: 700,
                      }}>
                        <MI name="sparkle" size={12} color={TM.color.primary} /> KI-Top-Treffer
                      </span>
                    )}
                    {r.onlineEnabled && (
                      <MetaBadge icon={<MI name="online" size={11} color={TM.color.inkMuted} />}>
                        Online
                      </MetaBadge>
                    )}
                    {hasFormular && (
                      <MetaBadge icon={<MI name="doc" size={11} color={TM.color.inkMuted} />}>
                        Formular
                      </MetaBadge>
                    )}
                  </div>
                )}
                <div style={{ fontSize: 15, fontWeight: 600, color: TM.color.ink, lineHeight: 1.35, marginBottom: 6 }}>{r.title}</div>
                <div style={{ fontSize: 12.5, color: TM.color.inkMuted, lineHeight: 1.45, marginBottom: 10 }}>{r.kurzbeschreibung}</div>
                <div style={{ display: 'flex', gap: 12, fontSize: 12.5, color: TM.color.inkMuted, flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><MI name="clock" size={12} /> {r.bearbeitungsdauer}</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><MI name="euro" size={12} /> {r.kosten}</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><MI name="office" size={12} /> {r.zustaendig}</span>
                </div>
              </button>
            );
          })}
        </div>

        <button style={{
          marginTop: 14, width: '100%', background: 'transparent', border: `1px dashed ${TM.color.border}`,
          borderRadius: 10, padding: '14px', fontSize: 14, fontWeight: 600, color: TM.color.primary,
          cursor: 'pointer', fontFamily: TM.font.sans,
        }}>Weitere 10 Leistungen laden</button>
      </div>
    </div>
  );
}

// Kontakt-Akkordeon
function ContactCard({ r }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div style={{
      background: '#fff', border: `1px solid ${TM.color.border}`, borderRadius: 8, overflow: 'hidden',
    }}>
      <button onClick={() => setOpen(!open)} style={{
        width: '100%', textAlign: 'left', border: 'none', background: 'transparent',
        padding: '14px 16px', display: 'flex', alignItems: 'flex-start', gap: 12,
        cursor: 'pointer', fontFamily: TM.font.sans,
      }}>
        <div style={{ width: 32, height: 32, borderRadius: 8, background: TM.color.behoerdeBg, border: `1px solid ${TM.color.behoerdeBorder}`, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <MI name="office" size={14} color={TM.color.behoerdeInk} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: TM.color.inkSubtle, letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 3 }}>Zuständig</div>
          <div style={{ fontSize: 14, fontWeight: 700, color: TM.color.ink, lineHeight: 1.3, marginBottom: 2 }}>
            Gewerbe- & Bestattungswesen
          </div>
          <div style={{ fontSize: 12, color: TM.color.inkMuted }}>Lohtorstr. 21 · Mo–Fr 8:00–12:00</div>
        </div>
        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
          <div style={{ width: 32, height: 32, borderRadius: 8, background: TM.color.surfaceAlt, border: `1px solid ${TM.color.border}`, display: 'grid', placeItems: 'center' }}>
            <MI name="phone" size={13} color={TM.color.primary} />
          </div>
          <div style={{ width: 32, height: 32, borderRadius: 8, background: TM.color.surfaceAlt, border: `1px solid ${TM.color.border}`, display: 'grid', placeItems: 'center' }}>
            <MI name={open ? 'chevDown' : 'chev'} size={13} color={TM.color.inkSubtle} />
          </div>
        </div>
      </button>
      {open && (
        <div style={{ padding: '0 16px 16px', borderTop: `1px solid ${TM.color.divider}` }}>
          {/* Map placeholder */}
          <div style={{
            height: 120, background: `linear-gradient(135deg, #e8ecf2 0%, #dbe3ed 50%, #c5d1e0 100%)`,
            borderRadius: 8, margin: '14px 0', position: 'relative', overflow: 'hidden',
          }}>
            <svg width="100%" height="100%" viewBox="0 0 300 120" style={{ position: 'absolute', inset: 0 }}>
              <path d="M0 40 L80 30 L160 50 L240 35 L300 60" stroke="#b6c4d6" strokeWidth="1" fill="none" />
              <path d="M0 80 L100 70 L200 85 L300 75" stroke="#b6c4d6" strokeWidth="1" fill="none" />
              <path d="M50 0 L60 120" stroke="#b6c4d6" strokeWidth="1" fill="none" />
              <path d="M180 0 L200 120" stroke="#b6c4d6" strokeWidth="1" fill="none" />
            </svg>
            <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -100%)' }}>
              <MI name="location" size={24} color={TM.color.primary} />
            </div>
          </div>
          <div style={{ fontSize: 13, lineHeight: 1.6, color: TM.color.ink, marginBottom: 10 }}>
            <b>Gewerbe- und Bestattungswesen</b><br />
            Lohtorstraße 21<br />
            74072 Heilbronn
          </div>
          <div style={{ fontSize: 12, color: TM.color.inkMuted, lineHeight: 1.5, marginBottom: 12 }}>
            <b style={{ color: TM.color.ink }}>Sprechzeiten:</b> Mo–Fr 8:00–12:00, Do zusätzlich 14:00–17:00
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button style={{ flex: 1, background: '#fff', border: `1px solid ${TM.color.border}`, borderRadius: 8, padding: '10px', fontSize: 12, fontWeight: 600, color: TM.color.primary, cursor: 'pointer', fontFamily: TM.font.sans, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <MI name="phone" size={12} color={TM.color.primary} /> Anrufen
            </button>
            <button style={{ flex: 1, background: '#fff', border: `1px solid ${TM.color.border}`, borderRadius: 8, padding: '10px', fontSize: 12, fontWeight: 600, color: TM.color.primary, cursor: 'pointer', fontFamily: TM.font.sans, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <MI name="mail" size={12} color={TM.color.primary} /> E-Mail
            </button>
            <button style={{ flex: 1, background: '#fff', border: `1px solid ${TM.color.border}`, borderRadius: 8, padding: '10px', fontSize: 12, fontWeight: 600, color: TM.color.primary, cursor: 'pointer', fontFamily: TM.font.sans, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <MI name="map" size={12} color={TM.color.primary} /> Karte
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// SCREEN 3 — DETAIL
// ═══════════════════════════════════════════════════════════════
function MobileDetail({ r, onBack }) {
  const hasFormular = HAS_FORMULAR[r.id];
  const [footnoteUsed, setFootnoteUsed] = React.useState(false);

  // Build footnote numbering: each unique q-id gets a number
  const refMap = {};
  let counter = 0;
  const addRef = (id) => {
    if (!(id in refMap)) { counter += 1; refMap[id] = counter; }
    return refMap[id];
  };
  LLM_SUMMARY.forEach(p => p.refs.forEach(addRef));
  NEXT_STEPS.forEach(p => p.refs.forEach(addRef));

  const handleFootnote = (ref) => {
    setFootnoteUsed(true);
    scrollToQ(ref);
  };
  const backToSummary = () => {
    scrollToTop();
    setTimeout(() => setFootnoteUsed(false), 600);
  };

  return (
    <div style={{ background: TM.color.bg, minHeight: '100%', fontFamily: TM.font.sans, display: 'flex', flexDirection: 'column' }}>
      {/* Sticky header */}
      <div style={{
        position: 'sticky', top: 0, background: 'rgba(247,245,240,.92)',
        backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
        padding: '52px 16px 10px', zIndex: 20, borderBottom: `1px solid ${TM.color.divider}`,
        display: 'flex', alignItems: 'center', gap: 8,
      }}>
        <button onClick={onBack} style={{
          width: 36, height: 36, borderRadius: 10, border: `1px solid ${TM.color.border}`,
          background: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer', flexShrink: 0,
        }}><MI name="back" size={15} color={TM.color.ink} /></button>
        <div style={{ fontSize: 14, fontWeight: 700, color: TM.color.ink, flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {r.title}
        </div>
        <button style={{ width: 36, height: 36, borderRadius: 10, border: `1px solid ${TM.color.border}`, background: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer', flexShrink: 0 }}>
          <MI name="more" size={15} color={TM.color.ink} />
        </button>
      </div>

      {/* 1. Title + key facts */}
      <div id="summary-top" style={{ padding: '18px 20px 16px', background: '#fff', borderBottom: `1px solid ${TM.color.divider}` }}>
        <div style={{ display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
          {r.onlineEnabled && (
            <MetaBadge icon={<MI name="online" size={10} color={TM.color.inkMuted} />}>Online möglich</MetaBadge>
          )}
          {hasFormular && (
            <MetaBadge icon={<MI name="doc" size={10} color={TM.color.inkMuted} />}>Formular</MetaBadge>
          )}
        </div>
        <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.3, margin: '0 0 12px', lineHeight: 1.2, color: TM.color.ink }}>
          {r.title}
        </h1>
        <div style={{ display: 'flex', gap: 14, fontSize: 12, color: TM.color.inkMuted, flexWrap: 'wrap' }}>
          <span><b style={{ color: TM.color.ink }}>{r.kosten}</b> Gebühr</span>
          <span>·</span>
          <span><b style={{ color: TM.color.ink }}>{r.bearbeitungsdauer}</b></span>
        </div>
      </div>

      {/* 2. Kontakt / Organisationseinheit */}
      <div style={{ padding: '14px 16px 0' }}>
        <ContactCard r={r} />
      </div>

      {/* 3. Onlinedienste & Formulare */}
      {(r.onlineEnabled || hasFormular) && (
        <div style={{ padding: '14px 16px 0' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: TM.color.inkSubtle, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 8, paddingLeft: 4 }}>
            Direkt erledigen
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {r.onlineEnabled && (
              <button style={{
                background: '#fff', border: `1px solid ${TM.color.border}`, borderRadius: 8,
                padding: '14px 16px', cursor: 'pointer', fontFamily: TM.font.sans, textAlign: 'left',
                display: 'flex', alignItems: 'center', gap: 12,
              }}>
                <div style={{ width: 36, height: 36, borderRadius: 8, background: TM.color.primary, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <MI name="online" size={16} color="#fff" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: TM.color.ink, marginBottom: 2 }}>Online-Anmeldung</div>
                  <div style={{ fontSize: 12, color: TM.color.inkMuted }}>EAP-Portal · BundID erforderlich</div>
                </div>
                <MI name="arrow" size={14} color={TM.color.inkSubtle} />
              </button>
            )}
            {hasFormular && (
              <button style={{
                background: '#fff', border: `1px solid ${TM.color.border}`, borderRadius: 8,
                padding: '14px 16px', cursor: 'pointer', fontFamily: TM.font.sans, textAlign: 'left',
                display: 'flex', alignItems: 'center', gap: 12,
              }}>
                <div style={{ width: 36, height: 36, borderRadius: 8, background: TM.color.surfaceMuted, border: `1px solid ${TM.color.border}`, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <MI name="doc" size={16} color={TM.color.ink} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: TM.color.ink, marginBottom: 2 }}>Formular „GewA 1"</div>
                  <div style={{ fontSize: 12, color: TM.color.inkMuted }}>PDF · zum Ausdrucken · 240 KB</div>
                </div>
                <MI name="arrow" size={14} color={TM.color.inkSubtle} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4. KI-Zusammenfassung (blauer Kasten, kann angeschnitten sein) */}
      <div style={{ padding: '18px 16px 0' }}>
        <div style={{
          background: TM.color.primarySoft, border: `1px solid #c7d3e6`, borderRadius: 10,
          padding: '14px 16px 16px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <div style={{ width: 22, height: 22, borderRadius: 5, background: TM.color.primary, display: 'grid', placeItems: 'center' }}>
              <MI name="sparkle" size={12} color="#fff" />
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: TM.color.primary, letterSpacing: 0.6, textTransform: 'uppercase' }}>
              KI-Zusammenfassung
            </div>
          </div>

          <div style={{ fontSize: 14.5, lineHeight: 1.6, color: TM.color.ink }}>
            {LLM_SUMMARY.map((p, i) => (
              <React.Fragment key={i}>
                {p.text}
                {p.refs.map((ref) => (
                  <Footnote key={ref} n={refMap[ref]} onClick={() => handleFootnote(ref)} />
                ))}
              </React.Fragment>
            ))}
          </div>

          <div style={{ marginTop: 14, padding: '12px 12px', background: 'rgba(255,255,255,.6)', borderRadius: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: TM.color.primary, letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 5 }}>
              <MI name="sparkle" size={11} color={TM.color.primary} /> Nächste Schritte
            </div>
            <ol style={{ margin: 0, padding: 0, listStyle: 'none' }}>
              {NEXT_STEPS.map((s, i) => (
                <li key={i} style={{ display: 'flex', gap: 10, padding: '6px 0', alignItems: 'flex-start' }}>
                  <div style={{ width: 18, height: 18, borderRadius: '50%', background: TM.color.primary, color: '#fff', display: 'grid', placeItems: 'center', fontSize: 10.5, fontWeight: 700, flexShrink: 0, marginTop: 1 }}>{i + 1}</div>
                  <div style={{ fontSize: 13.5, lineHeight: 1.5, color: TM.color.ink }}>
                    {s.t}
                    {s.refs.map((ref) => (
                      <Footnote key={ref} n={refMap[ref]} onClick={() => handleFootnote(ref)} />
                    ))}
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div style={{ fontSize: 10.5, color: TM.color.primary, opacity: .75, marginTop: 10, lineHeight: 1.4 }}>
            Die Fußnoten springen zum amtlichen Originaltext unten.
          </div>
        </div>
      </div>

      {/* 5. Amtliche Informationen */}
      <div style={{ padding: '24px 20px 10px', display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ height: 1, flex: 1, background: TM.color.divider }} />
        <div style={{ fontSize: 11, fontWeight: 700, color: TM.color.inkSubtle, letterSpacing: 0.9, textTransform: 'uppercase' }}>
          Amtliche Informationen
        </div>
        <div style={{ height: 1, flex: 1, background: TM.color.divider }} />
      </div>

      <div style={{ padding: '0 16px' }}>
        {Object.entries(
          ORIGINAL_CONTENT.reduce((acc, q) => {
            (acc[q.section] = acc[q.section] || []).push(q); return acc;
          }, {})
        ).map(([section, quellen]) => (
          <div key={section} style={{ background: '#fff', border: `1px solid ${TM.color.border}`, borderRadius: 8, marginBottom: 10, overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', borderBottom: `1px solid ${TM.color.divider}`, background: TM.color.surfaceAlt }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: TM.color.ink }}>{section}</div>
            </div>
            {quellen.map((q) => (
              <div key={q.id} id={'src-' + q.id} style={{
                padding: '12px 16px', fontSize: 14, lineHeight: 1.6, color: TM.color.ink,
                display: 'flex', gap: 10, alignItems: 'flex-start',
                borderBottom: `1px solid ${TM.color.divider}`,
              }}>
                {refMap[q.id] ? (
                  <div style={{
                    minWidth: 22, height: 22, borderRadius: 4, background: TM.color.primarySoft,
                    color: TM.color.primary, display: 'grid', placeItems: 'center',
                    fontSize: 11, fontWeight: 700, flexShrink: 0, marginTop: 1,
                  }}>{refMap[q.id]}</div>
                ) : (
                  <div style={{ minWidth: 22 }} />
                )}
                <div style={{ flex: 1 }}>{q.text}</div>
              </div>
            ))}
          </div>
        ))}

        <div style={{ padding: '16px 8px 24px', fontSize: 11, color: TM.color.inkSubtle, lineHeight: 1.5 }}>
          Quelle: Serviceportal Baden-Württemberg · Stadt Heilbronn. Stand: Oktober 2024.
        </div>
      </div>

      {/* Sticky bottom action bar (inkl. Zurück-Button) — sticky statt fixed (iOS-Frame-kompatibel) */}
      <div style={{
        position: 'sticky', bottom: 0, marginTop: 'auto',
        padding: '10px 14px 28px',
        background: 'linear-gradient(to top, #fff 65%, rgba(255,255,255,.92) 92%, rgba(255,255,255,0))',
        zIndex: 30,
      }}>
        {footnoteUsed && (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
            <button onClick={backToSummary} style={{
              background: TM.color.primary, color: '#fff', border: 'none', borderRadius: 999,
              padding: '10px 16px', fontSize: 14, fontWeight: 700, fontFamily: TM.font.sans,
              cursor: 'pointer', boxShadow: '0 4px 14px rgba(11,42,91,.35)',
              display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44,
            }}>
              <MI name="arrowUp" size={14} color="#fff" /> Zurück zur Zusammenfassung
            </button>
          </div>
        )}
        <div style={{ display: 'flex', gap: 6 }}>
          {r.onlineEnabled && (
            <button style={{
              flex: 1, background: TM.color.primary, color: '#fff', border: 'none', borderRadius: 8,
              padding: '14px', fontSize: 15, fontWeight: 700, fontFamily: TM.font.sans, cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48,
            }}><MI name="online" size={15} color="#fff" /> Online erledigen</button>
          )}
          <button style={{
            background: '#fff', color: TM.color.primary, border: `1.5px solid ${TM.color.primary}`, borderRadius: 8,
            padding: '0 16px', fontSize: 13, fontWeight: 700, fontFamily: TM.font.sans, cursor: 'pointer',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 48,
          }}><MI name="phone" size={15} /></button>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// FLOW
// ═══════════════════════════════════════════════════════════════
function MobileFlow() {
  const [view, setView] = React.useState('search');
  const [query, setQuery] = React.useState('');
  const [selected, setSelected] = React.useState(null);
  if (view === 'detail' && selected) {
    return <MobileDetail r={selected} onBack={() => setView('results')} />;
  }
  if (view === 'results') {
    return <MobileResults query={query} onBack={() => setView('search')} onOpen={(r) => { setSelected(r); setView('detail'); }} />;
  }
  return <MobileSearch onSubmit={(q) => { setQuery(q); setView('results'); }} />;
}

window.MobileSearch = MobileSearch;
window.MobileResults = MobileResults;
window.MobileDetail = MobileDetail;
window.MobileFlow = MobileFlow;
window.MOCK_DETAIL_FOR_MOBILE = window.MOCK_LEISTUNGEN[0];
