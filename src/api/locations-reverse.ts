import type { IncomingMessage, ServerResponse } from "node:http";
import { reverseLocation } from "../lib/pvog";

export async function handleLocationsReverse(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const host = req.headers.host ?? "localhost";
  const full = new URL(req.url ?? "/", `http://${host}`);
  const lat = Number(full.searchParams.get("lat"));
  const lon = Number(full.searchParams.get("lon"));

  res.setHeader("content-type", "application/json");
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: "lat und lon (Zahlen) erforderlich" }));
    return;
  }

  try {
    const orte = await reverseLocation(lat, lon);
    const first = Array.isArray(orte) ? orte[0] : null;
    if (!first) {
      res.statusCode = 404;
      res.end(JSON.stringify({ error: "kein Ort gefunden" }));
      return;
    }
    res.statusCode = 200;
    res.end(JSON.stringify({ name: first.name, ars: first.ars, plz: first.plz }));
  } catch (err) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: (err as Error).message }));
  }
}
