import { AiError, type AiProvider, type StructuredRequest, type TextRequest } from "./types";

/** The slice of the Anthropic SDK this adapter uses, so tests can supply a fake. */
export interface AnthropicLike {
  messages: {
    create(params: Record<string, unknown>): Promise<{ content: { type: string; text?: string; input?: unknown }[] }>;
  };
}

export interface AnthropicOptions {
  apiKey?: string;
  model: string;
  timeoutMs: number;
  client?: AnthropicLike;
}

function mapError(err: unknown): AiError {
  const status = (err as { status?: number })?.status;
  const name = (err as { name?: string })?.name ?? "";
  if (status === 401 || status === 403) return new AiError("auth", "The AI service rejected the API key.");
  if (status === 429) return new AiError("rate_limit", "The AI service is rate limiting.");
  if (status === 408 || /timeout/i.test(name)) return new AiError("timeout", "The AI service timed out.");
  if (status && status >= 500) return new AiError("unavailable", "The AI service is unavailable.");
  if (status && status >= 400) return new AiError("bad_output", "The AI service refused the request.");
  return new AiError("unavailable", "Couldn't reach the AI service.");
}

/** Anthropic's Messages API with forced tool use for structured output. The SDK loads only when this provider is chosen. */
export class AnthropicProvider implements AiProvider {
  readonly id = "anthropic";
  readonly defaultModel: string;
  private o: AnthropicOptions;
  private client: AnthropicLike | null;

  constructor(options: AnthropicOptions) {
    this.o = options;
    this.defaultModel = options.model;
    this.client = options.client ?? null;
  }

  private async sdk(): Promise<AnthropicLike> {
    if (this.client) return this.client;
    if (!this.o.apiKey) throw new AiError("config", "ANTHROPIC_API_KEY is not set.");
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    this.client = new Anthropic({ apiKey: this.o.apiKey, timeout: this.o.timeoutMs, maxRetries: 0 }) as unknown as AnthropicLike;
    return this.client;
  }

  async structured(req: StructuredRequest): Promise<unknown> {
    const client = await this.sdk();
    let res;
    try {
      res = await client.messages.create({
        model: req.model ?? this.o.model,
        max_tokens: req.maxTokens,
        ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
        system: req.system,
        messages: req.messages,
        tools: [{ name: req.tool.name, description: req.tool.description, input_schema: req.tool.parameters }],
        tool_choice: { type: "tool", name: req.tool.name },
      });
    } catch (err) {
      throw mapError(err);
    }
    const block = res.content.find((b) => b.type === "tool_use");
    if (!block || block.input === undefined) throw new AiError("bad_output", "The model did not call the tool.");
    return block.input;
  }

  async text(req: TextRequest): Promise<string> {
    const client = await this.sdk();
    let res;
    try {
      res = await client.messages.create({
        model: req.model ?? this.o.model,
        max_tokens: req.maxTokens,
        ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
        system: req.system,
        messages: req.messages,
      });
    } catch (err) {
      throw mapError(err);
    }
    const text = res.content
      .filter((b) => b.type === "text" && b.text)
      .map((b) => b.text)
      .join("")
      .trim();
    if (!text) throw new AiError("bad_output", "The model returned nothing.");
    return text;
  }
}
