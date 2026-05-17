import { useEffect, useMemo, useRef, useState } from "react";
import { KolCombobox } from "@public-ui/react-v19";

export type Location = { name: string; ars: string };

type Suggestion = { name: string; ars: string; plz?: string };

const DEFAULT: Location = { name: "Heilbronn, Neckar", ars: "081210000000" };
const DEFAULT_ITEMS: Suggestion[] = [
  { name: "Heilbronn, Neckar", ars: "081210000000", plz: "74072" },
];

function formatLabel(s: Suggestion): string {
  return s.plz ? `${s.name} (${s.plz})` : s.name;
}

export function LocationPicker({
  value,
  onChange,
}: {
  value: Location | null;
  onChange: (v: Location) => void;
}) {
  const [items, setItems] = useState<Suggestion[]>(DEFAULT_ITEMS);
  const [text, setText] = useState(value?.name ?? DEFAULT.name);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentQuery = useRef("");
  const hostRef = useRef<HTMLKolComboboxElement | null>(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    if (!value) onChange(DEFAULT);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Externe value-Aenderungen (z.B. Geolocation-Reverse) ins text-Input
  // spiegeln — sonst steht der initiale Default weiter sichtbar.
  useEffect(() => {
    if (value && value.name !== text) setText(value.name);
  }, [value?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  // Nach Prop-Update der Suggestions die Combobox zwingen, ihren Filter
  // neu laufen zu lassen + ggf. Dropdown zu oeffnen. KolCombobox reagiert
  // intern nur auf echte input-Events, nicht auf externe _suggestions-Aenderungen.
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    const host = hostRef.current;
    const shadow = host?.shadowRoot;
    const inp = shadow?.querySelector("input");
    if (!inp) return;
    inp.dispatchEvent(new Event("input", { bubbles: true }));
  }, [items]);

  const suggestions = useMemo(() => items.map(formatLabel), [items]);
  const lookup = useMemo(() => {
    const m = new Map<string, Suggestion>();
    for (const it of items) m.set(formatLabel(it), it);
    return m;
  }, [items]);

  async function load(q: string) {
    currentQuery.current = q;
    try {
      const res = await fetch(`/api/locations?q=${encodeURIComponent(q)}`);
      if (!res.ok) return;
      const data = (await res.json()) as Suggestion[];
      if (q !== currentQuery.current) return;
      setItems(data.length > 0 ? data : DEFAULT_ITEMS);
    } catch {
      /* stumm */
    }
  }

  // KolCombobox ruft Callbacks uneinheitlich auf:
  //  - onInput(event)                      — Event, value in e.target.value
  //  - onChange(CustomEvent, value)        — bei Suggestion-Select, value als 2. Arg
  //  - onChange(event)                     — bei normalem change, value in e.target.value
  // Deshalb defensiv aus allen Quellen lesen.
  function extractValue(e: Event, v?: unknown): string {
    if (typeof v === "string") return v;
    const detail = (e as CustomEvent<{ value?: unknown }>).detail;
    if (detail && typeof detail === "object" && typeof detail.value === "string") {
      return detail.value;
    }
    const target = e.target as HTMLInputElement | null;
    if (target && typeof target.value === "string") return target.value;
    return "";
  }

  function handleInput(e: Event, v?: unknown) {
    const s = extractValue(e, v);
    setText(s);
    if (timer.current) clearTimeout(timer.current);
    if (s.length < 2) return;
    timer.current = setTimeout(() => load(s), 120);
  }

  function handleChange(e: Event, v?: unknown) {
    const s = extractValue(e, v);
    setText(s);
    const hit = lookup.get(s);
    if (hit) onChange({ name: hit.name, ars: hit.ars });
  }

  return (
    <div className="location-wrap">
      <KolCombobox
        ref={hostRef}
        _label="Ort"
        _placeholder="Ort wählen…"
        _value={text}
        _suggestions={suggestions}
        _on={{ onInput: handleInput, onChange: handleChange }}
      />
    </div>
  );
}
