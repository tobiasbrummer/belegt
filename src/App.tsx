import { useEffect, useState } from "react";
import { MobileSearch } from "./components/MobileSearch";
import { MobileResults } from "./components/MobileResults";
import { MobileDetail } from "./components/MobileDetail";
import type { Location } from "./components/LocationPicker";
import type { Fragment, Leistung } from "./lib/types";
import { useAskAgent } from "./lib-mobile/useAskAgent";

const DEFAULT_LOC: Location = { name: "Heilbronn, Neckar", ars: "081210000000" };

type View = "search" | "results" | "detail";

export function App() {
  const [view, setView] = useState<View>("search");
  const [location, setLocation] = useState<Location>(DEFAULT_LOC);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Fragment<Leistung> | null>(null);
  const agent = useAskAgent();

  // Beim App-Start: Geolocation-Permission anfragen, dann reverse-geocoden.
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch(
            `/api/locations/reverse?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`,
          );
          if (!res.ok) return;
          const data = (await res.json()) as { name?: string; ars?: string };
          if (data.name && data.ars) setLocation({ name: data.name, ars: data.ars });
        } catch {
          /* stumm */
        }
      },
      () => {
        /* Denied — Default bleibt */
      },
      { timeout: 6000, enableHighAccuracy: false, maximumAge: 60_000 },
    );
  }, []);

  const submit = (q: string) => {
    setQuery(q);
    setView("results");
    void agent.ask(q, location);
  };

  if (view === "results") {
    return (
      <MobileResults
        query={query}
        location={location}
        onLocationChange={setLocation}
        fragments={agent.fragments}
        relevantIds={agent.relevantIds}
        relevantScores={agent.relevantScores}
        loading={agent.loading}
        error={agent.error}
        onBack={() => setView("search")}
        onOpen={(l) => {
          setSelected(l);
          setView("detail");
        }}
      />
    );
  }

  if (view === "detail" && selected) {
    return (
      <MobileDetail
        leistung={selected}
        allFragments={agent.fragments}
        location={location}
        onBack={() => setView("results")}
      />
    );
  }

  return (
    <MobileSearch
      location={location}
      onLocationChange={setLocation}
      onSubmit={submit}
    />
  );
}
