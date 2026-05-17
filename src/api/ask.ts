import type { IncomingMessage, ServerResponse } from "node:http";
import { askAgentStream } from "../lib/agent";
import type { Provider } from "../lib/mistral";

function parseProvider(v: unknown): Provider | undefined {
  return v === "mistral" || v === "openrouter" || v === "local" ? v : undefined;
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.from(chunk as Buffer));
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export async function handleAsk(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = (await readJsonBody(req)) as {
    query?: string;
    location?: { name: string; ars: string };
    mode?: "initial" | "refine";
    previousFragmentIds?: string[];
    provider?: string;
    model?: string;
  };
  const provider = parseProvider(body.provider);
  const model = typeof body.model === "string" && body.model.trim() ? body.model.trim() : undefined;
  const query = (body.query ?? "").trim();
  if (!query) {
    res.statusCode = 400;
    res.end("Query fehlt");
    return;
  }

  const locationContext =
    body.location && body.location.ars && body.location.name
      ? { name: body.location.name, ars: body.location.ars }
      : undefined;
  const mode: "initial" | "refine" = body.mode === "refine" ? "refine" : "initial";
  const previousFragmentIds = Array.isArray(body.previousFragmentIds)
    ? body.previousFragmentIds.filter((x): x is string => typeof x === "string")
    : [];

  res.statusCode = 200;
  res.setHeader("content-type", "text/event-stream; charset=utf-8");
  res.setHeader("cache-control", "no-cache, no-transform");
  res.setHeader("x-accel-buffering", "no");

  const send = (ev: unknown): void => {
    res.write(`data: ${JSON.stringify(ev)}\n\n`);
  };

  try {
    for await (const ev of askAgentStream(query, {
      locationContext,
      mode,
      previousFragmentIds,
      provider,
      model,
    })) {
      send(ev);
    }
  } catch (err) {
    send({ kind: "error", message: (err as Error).message });
  } finally {
    res.write("data: [DONE]\n\n");
    res.end();
  }
}
