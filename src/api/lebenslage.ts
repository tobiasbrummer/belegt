import type { IncomingMessage, ServerResponse } from "node:http";
import { getLebenslagen } from "../lib/pvog";
import type { Lebenslage } from "../lib/types";

function findInTree(nodes: Lebenslage[] | undefined, code: string): Lebenslage | null {
  if (!nodes) return null;
  for (const n of nodes) {
    if (n.code === code) return n;
    const hit = findInTree(n.children, code);
    if (hit) return hit;
  }
  return null;
}

// Deterministischer Lookup einer Lebenslage. Wird vom Frontend genutzt, wenn
// der Agent waehrend der Suche keine `expandLebenslage` ausgefuehrt hat —
// dann leitet das UI die haeufigste personalMatters-Code-ID aus den
// Treffern ab und holt den Namen + Beschreibung hier nach.
export async function handleLebenslage(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", "http://x");
  const ars = url.searchParams.get("ars");
  const code = url.searchParams.get("code");
  if (!ars || !code) {
    res.statusCode = 400;
    res.end("ars + code required");
    return;
  }
  try {
    const tree = await getLebenslagen(ars);
    const node = findInTree(tree, code);
    if (!node) {
      res.statusCode = 404;
      res.end("not found");
      return;
    }
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.setHeader("cache-control", "public, max-age=3600");
    res.end(JSON.stringify(node));
  } catch (err) {
    res.statusCode = 500;
    res.end((err as Error).message);
  }
}
