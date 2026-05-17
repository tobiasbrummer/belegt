import type { IncomingMessage, ServerResponse } from "node:http";
import type { Fragment, Leistung } from "../lib/types";
import { buildChunks } from "../lib-explain/chunks";
import { explain } from "../lib-explain/agent";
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

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function handleExplain(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const body = (await readJsonBody(req)) as {
    leistung?: Fragment<Leistung>;
    allFragments?: Fragment[];
    provider?: string;
    model?: string;
  };
  const provider = parseProvider(body.provider);
  const model = typeof body.model === "string" && body.model.trim() ? body.model.trim() : undefined;

  res.statusCode = 200;
  res.setHeader("content-type", "text/event-stream; charset=utf-8");
  res.setHeader("cache-control", "no-cache, no-transform");
  res.setHeader("x-accel-buffering", "no");

  const send = (ev: unknown): void => {
    res.write(`data: ${JSON.stringify(ev)}\n\n`);
  };

  try {
    if (!body.leistung || !Array.isArray(body.allFragments)) {
      send({ kind: "error", message: "leistung + allFragments erwartet" });
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }

    const chunks = buildChunks(body.leistung, body.allFragments);
    // Vollstaendige Chunks ans Frontend — Frontend nutzt sie sowohl fuer
    // Ref-Aufloesung als auch fuer die Satz-granulare Akkordeon-Darstellung.
    send({ kind: "chunks", chunks });

    const result = await explain(chunks, { provider, model });

    // Fake-Streaming: validierte Segmente satzweise mit kleinem Delay.
    // (Echtes Token-Streaming wuerde das Retry-Modell brechen.)
    for (const seg of result.segments) {
      send({ kind: "segment", text: seg.text, refs: seg.refs });
      await sleep(35);
    }
    if (result.droppedSentences.length > 0) {
      send({
        kind: "dropped",
        count: result.droppedSentences.length,
        samples: result.droppedSentences.slice(0, 3),
      });
    }
    send({ kind: "done", segments: result.segments.length });
  } catch (err) {
    send({ kind: "error", message: (err as Error).message });
  } finally {
    res.write("data: [DONE]\n\n");
    res.end();
  }
}
