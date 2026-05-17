import type { IncomingMessage, ServerResponse } from "node:http";
import { resolveLocation } from "../lib/pvog";

export async function handleLocations(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const host = req.headers.host ?? "localhost";
  const full = new URL(req.url ?? "/", `http://${host}`);
  const q = (full.searchParams.get("q") ?? "").trim();

  res.setHeader("content-type", "application/json");
  if (q.length < 2) {
    res.statusCode = 200;
    res.end("[]");
    return;
  }

  try {
    const locs = await resolveLocation(q);
    const seen = new Set<string>();
    const out: Array<{ name: string; ars: string; plz?: string }> = [];
    for (const l of locs) {
      const key = `${l.ars}:${l.name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ name: l.name, ars: l.ars, plz: l.plz });
      if (out.length >= 15) break;
    }
    res.statusCode = 200;
    res.end(JSON.stringify(out));
  } catch (err) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: (err as Error).message }));
  }
}
