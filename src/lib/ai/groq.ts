import { callChat, callStructured, type StructuredTool } from "@/lib/ai";
import { MODEL } from "@/lib/ai";
import { AiError, type AiProvider, type StructuredRequest, type TextRequest } from "./types";

type StructuredFn = typeof callStructured;
type ChatFn = typeof callChat;

function mapGroq(err: unknown): AiError {
  const msg = err instanceof Error ? err.message : "";
  if (/api key|invalid|permission/i.test(msg)) return new AiError("auth", "The AI service rejected the API key.");
  if (/rate-limit|rate limit/i.test(msg)) return new AiError("rate_limit", "The AI service is rate limiting.");
  if (/couldn't reach|connection/i.test(msg)) return new AiError("unavailable", "Couldn't reach the AI service.");
  if (/GROQ_API_KEY is not set/i.test(msg)) return new AiError("config", "GROQ_API_KEY is not set.");
  if (/did not call a tool|malformed|schema/i.test(msg)) return new AiError("bad_output", "The model returned unusable output.");
  return new AiError("unavailable", "The AI service failed.");
}

/**
 * Codrill's existing provider. It reuses the Groq integration in src/lib/ai.ts (key from GROQ_API_KEY, the
 * same retries on failed tool calls), so choosing Groq adds no new service and no new key.
 */
export class GroqProvider implements AiProvider {
  readonly id = "groq";
  readonly defaultModel = MODEL;
  constructor(private deps: { structured?: StructuredFn; chat?: ChatFn } = {}) {}

  async structured(req: StructuredRequest): Promise<unknown> {
    const run = this.deps.structured ?? callStructured;
    try {
      return await run<unknown>({
        system: req.system,
        messages: req.messages,
        tool: { name: req.tool.name, description: req.tool.description, parameters: req.tool.parameters } as StructuredTool,
        maxTokens: req.maxTokens,
        model: req.model,
        temperature: req.temperature,
      });
    } catch (err) {
      throw mapGroq(err);
    }
  }

  async text(req: TextRequest): Promise<string> {
    const run = this.deps.chat ?? callChat;
    try {
      return await run({ system: req.system, messages: req.messages, maxTokens: req.maxTokens, model: req.model, temperature: req.temperature });
    } catch (err) {
      throw mapGroq(err);
    }
  }
}
