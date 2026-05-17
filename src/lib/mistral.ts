// Minimaler OpenAI-kompatibler LLM-Client mit Provider-Switch.
// Unterstuetzt: Mistral (direkt), OpenRouter (fuer Gemma, Qwen etc).

import { requireEnv } from "./env.js";

export type Provider = "mistral" | "openrouter" | "local";

const PROVIDERS: Record<Provider, { url: string; envKey: string }> = {
  mistral: {
    url: "https://api.mistral.ai/v1/chat/completions",
    envKey: "MISTRAL_API_KEY",
  },
  openrouter: {
    url: "https://openrouter.ai/api/v1/chat/completions",
    envKey: "OPENROUTER_API_KEY",
  },
  local: {
    url: "http://192.168.1.38:8080/v1/chat/completions",
    envKey: "",
  },
};

export type Role = "system" | "user" | "assistant" | "tool";

export type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

// Mistral Reasoning-Modelle (Magistral) geben content als strukturiertes
// Array zurueck: [{type:"thinking", thinking:[...]}, {type:"text", text:"..."}].
// Beim Zurueckschicken akzeptiert die API aber nur Strings oder null.
export type AssistantContentPart =
  | { type: "text"; text: string }
  | { type: "thinking"; thinking: Array<{ type: string; text: string }> };

export type Message =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | {
      role: "assistant";
      content?: string | null;
      tool_calls?: ToolCall[];
    }
  | { role: "tool"; content: string; tool_call_id: string; name?: string };

export type ToolDef = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>; // JSON-Schema
  };
};

export type ReasoningOption = {
  enabled?: boolean;
  effort?: "low" | "medium" | "high";
  max_tokens?: number;
  exclude?: boolean;
};

export type ChatRequest = {
  model: string;
  messages: Message[];
  tools?: ToolDef[];
  tool_choice?: "auto" | "any" | "none";
  temperature?: number;
  max_tokens?: number;
  // OpenRouter-spezifisch (wird von Mistral ignoriert):
  reasoning?: ReasoningOption;
};

export type ChatResponse = {
  id: string;
  choices: Array<{
    index: number;
    message: {
      role: "assistant";
      // Bei Reasoning-Modellen kann content ein Array von Parts sein.
      content: string | AssistantContentPart[] | null;
      tool_calls?: ToolCall[];
    };
    finish_reason: string;
  }>;
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
};

/** Normalisiert Magistral-Array-Content zu einem einzelnen String. */
export function flattenContent(
  c: string | AssistantContentPart[] | null | undefined,
): string {
  if (c == null) return "";
  if (typeof c === "string") return c;
  const parts: string[] = [];
  for (const p of c) {
    if (p.type === "text") parts.push(p.text);
    else if (p.type === "thinking") {
      for (const t of p.thinking) if (t.text) parts.push(t.text);
    }
  }
  return parts.join("\n");
}

export async function chat(
  req: ChatRequest,
  provider: Provider = "mistral",
): Promise<ChatResponse> {
  const cfg = PROVIDERS[provider];
  const key = cfg.envKey ? requireEnv(cfg.envKey) : "";
  const maxRetries = 5;
  let attempt = 0;
  while (true) {
    const res = await fetch(cfg.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(key ? { authorization: `Bearer ${key}` } : {}),
        ...(provider === "openrouter" && key
          ? {
              "HTTP-Referer": "https://github.com/toby/webcli-prototype2",
              "X-Title": "webcli prototype",
            }
          : {}),
      },
      body: JSON.stringify(req),
    });
    if (res.ok) return (await res.json()) as ChatResponse;

    const body = await res.text();
    const isRetriable = res.status === 429 || (res.status >= 500 && res.status < 600);
    if (isRetriable && attempt < maxRetries) {
      const wait = 1000 * Math.pow(2, attempt) + Math.random() * 500;
      await new Promise((r) => setTimeout(r, wait));
      attempt++;
      continue;
    }
    throw new Error(`${provider} ${res.status}: ${body.slice(0, 300)}`);
  }
}
