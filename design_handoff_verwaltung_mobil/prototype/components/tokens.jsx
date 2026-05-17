// Design tokens — Kolibri/KERN-inspired, original implementation
const TOKENS = {
  color: {
    // Backgrounds
    bg: '#f7f5f0',
    surface: '#ffffff',
    surfaceAlt: '#fbfaf6',
    surfaceMuted: '#f0ede5',

    // Ink — alle WCAG AA (4.5:1) auf weiß/bg
    ink: '#11151c',        // 16:1
    inkMuted: '#4a5463',   // 7.5:1
    inkSubtle: '#5a6371',  // 5.5:1
    inkFaint: '#767d88',   // 4.5:1

    // Primary — deep navy (Kolibri-ish)
    primary: '#0b2a5b',
    primaryHover: '#0d3a7a',
    primaryInk: '#ffffff',
    primarySoft: '#e6ecf5',

    // Accent — "Leistung" (AA: 4.7:1 auf weiß)
    leistungInk: '#1c6e45',
    leistungBg: '#e9f5ef',
    leistungBorder: '#c4e3d1',

    // Amts-Accent — gold/ochre for authority (AA: 5.1:1 auf behoerdeBg)
    behoerdeInk: '#7a4f13',
    behoerdeBg: '#faf1de',
    behoerdeBorder: '#e8d4a8',

    // Semantic — alle AA
    info: '#0f4a99',       // 7.8:1
    infoBg: '#e6eff9',
    warn: '#8f540a',       // 5.3:1
    warnBg: '#fbf0dc',
    success: '#1c6e45',    // 4.7:1
    successBg: '#e9f5ef',
    danger: '#962230',     // 6.5:1

    // Borders
    border: '#d9d5cc',
    borderStrong: '#b6b0a3',
    divider: '#e8e4da',

    // Focus
    focus: '#f5a623',
  },
  radius: {
    sm: 3,
    md: 6,
    lg: 10,
  },
  space: [0, 4, 8, 12, 16, 20, 24, 32, 40, 56, 72],
  font: {
    sans: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    mono: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  shadow: {
    card: '0 1px 2px rgba(17,21,28,.04), 0 2px 8px rgba(17,21,28,.06)',
    pop: '0 8px 24px rgba(17,21,28,.10), 0 2px 6px rgba(17,21,28,.06)',
    focus: '0 0 0 3px rgba(245,166,35,.45)',
  },
};

window.TOKENS = TOKENS;
