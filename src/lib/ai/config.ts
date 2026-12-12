// Which AI service the live interviewer uses, and how, read from the environment. Server only: keys never
// reach the browser, and nothing here is exposed by an API route.
//
//   LIVE_AI_PROVIDER      groq (default) | openai-compatible | anthropic
//   LIVE_AI_MODEL         model name for the chosen provider (groq falls back to GROQ_MODEL)
//   LIVE_AI_BASE_URL      openai-compatible only, e.g. https://openrouter.ai/api/v1 or http://localhost:11434/v1
//   LIVE_AI_API_KEY       openai-compatible only (optional for local servers)
//   LIVE_AI_STRUCTURED    openai-compatible only: tools (default) | json
//   ANTHROPIC_API_KEY     anthropic only
//   LIVE_AI_TIMEOUT_MS    per request, default 30000
//   LIVE_AI_MAX_TOKENS    reply budget, default 900
//   LIVE_AI_TEMPERATURE   optional
//   LIVE_MAX_TURNS        most AI turns one interview may use, default 80
import { AnthropicProvider } from "./anthropic";
import { GroqProvider } from "./groq";
import { OpenAiCompatibleProvider } from "./openaiCompatible";
import { AiError, type AiProvider } from "./types";

export type ProviderName = "groq" | "openai-compatible" | "anthropic";
export const PROVIDER_NAMES: ProviderName[] = ["groq", "openai-compatible", "anthropic"];

export interface LiveAiConfig {
  provider: ProviderName;
  model: string | undefined;
  baseUrl: string | undefined;
  structuredMode: "tools" | "json";
  timeoutMs: number;
  maxOutputTokens: number;
  temperature: number | undefined;
  maxTurns: number;
}

type Env = Record<string, string | undefined>;

const int = (v: string | undefined, fallback: number, min: number, max: number) => {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export function getLiveAiConfig(env: Env = process.env): LiveAiConfig {
  const raw = (env.LIVE_AI_PROVIDER ?? "groq").trim().toLowerCase();
  if (!(PROVIDER_NAMES as string[]).includes(raw)) {
    throw new AiError("config", `LIVE_AI_PROVIDER must be one of: ${PROVIDER_NAMES.join(", ")}.`);
  }
  const temperature = Number.parseFloat(env.LIVE_AI_TEMPERATURE ?? "");
  return {
    provider: raw as ProviderName,
    model: env.LIVE_AI_MODEL?.trim() || undefined,
    baseUrl: env.LIVE_AI_BASE_URL?.trim() || undefined,
    structuredMode: env.LIVE_AI_STRUCTURED === "json" ? "json" : "tools",
    timeoutMs: int(env.LIVE_AI_TIMEOUT_MS, 30_000, 2_000, 120_000),
    maxOutputTokens: int(env.LIVE_AI_MAX_TOKENS, 900, 200, 4_000),
    temperature: Number.isFinite(temperature) ? Math.min(1.5, Math.max(0, temperature)) : undefined,
    maxTurns: int(env.LIVE_MAX_TURNS, 80, 5, 500),
  };
}

/** The default model for Anthropic when none is configured. Set LIVE_AI_MODEL to choose another. */
export const ANTHROPIC_DEFAULT_MODEL = "claude-sonnet-4-6";

export function createProvider(config: LiveAiConfig, env: Env = process.env): AiProvider {
  switch (config.provider) {
    case "groq":
      return new GroqProvider();
    case "anthropic":
      return new AnthropicProvider({ apiKey: env.ANTHROPIC_API_KEY, model: config.model ?? ANTHROPIC_DEFAULT_MODEL, timeoutMs: config.timeoutMs });
    case "openai-compatible": {
      if (!config.baseUrl) throw new AiError("config", "LIVE_AI_BASE_URL is required for the openai-compatible provider.");
      if (!config.model) throw new AiError("config", "LIVE_AI_MODEL is required for the openai-compatible provider.");
      return new OpenAiCompatibleProvider({
        baseUrl: config.baseUrl,
        apiKey: env.LIVE_AI_API_KEY,
        model: config.model,
        timeoutMs: config.timeoutMs,
        structuredMode: config.structuredMode,
      });
    }
  }
}

let cached: { key: string; provider: AiProvider; config: LiveAiConfig } | null = null;

/** The configured provider, built once per server process (rebuilt if the settings change). */
export function liveAi(env: Env = process.env): { provider: AiProvider; config: LiveAiConfig } {
  const key = JSON.stringify([env.LIVE_AI_PROVIDER, env.LIVE_AI_MODEL, env.LIVE_AI_BASE_URL, env.LIVE_AI_STRUCTURED, env.LIVE_AI_TIMEOUT_MS, env.LIVE_AI_MAX_TOKENS, env.LIVE_AI_TEMPERATURE, env.LIVE_MAX_TURNS]);
  if (!cached || cached.key !== key) {
    const config = getLiveAiConfig(env);
    cached = { key, config, provider: createProvider(config, env) };
  }
  return { provider: cached.provider, config: cached.config };
}
