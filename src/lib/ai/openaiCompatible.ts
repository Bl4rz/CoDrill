import { AiError, extractJson, type AiProvider, type StructuredRequest, type TextRequest } from "./types";

export interface OpenAiCompatibleOptions {
  /** For example https://api.openai.com/v1, https://openrouter.ai/api/v1 or http://localhost:11434/v1 (Ollama) */
  baseUrl: string;
  apiKey?: string;
  model: string;
  timeoutMs: number;
  /** "tools" uses function calling. "json" asks for a JSON object, for servers without tool support. */
  structuredMode?: "tools" | "json";
  fetchImpl?: typeof fetch;
}

interface ChatResponse {
  choices?: { message?: { content?: string | null; tool_calls?: { function?: { arguments?: string } }[] } }[];
}

/** Any service that speaks the OpenAI chat-completions format: OpenAI, OpenRouter, Together, vLLM, Ollama, LM Studio... */
export class OpenAiCompatibleProvider implements AiProvider {
  readonly id = "openai-compatible";
  readonly defaultModel: string;
  private o: OpenAiCompatibleOptions;

  constructor(options: OpenAiCompatibleOptions) {
    this.o = options;
    this.defaultModel = options.model;
  }

  private async post(body: Record<string, unknown>): Promise<ChatResponse> {
    const f = this.o.fetchImpl ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.o.timeoutMs);
    let res: Response;
    try {
      res = await f(`${this.o.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(this.o.apiKey ? { Authorization: `Bearer ${this.o.apiKey}` } : {}) },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") throw new AiError("timeout", "The AI service took too long.");
      throw new AiError("unavailable", "Couldn't reach the AI service.");
    } finally {
      clearTimeout(timer);
    }
    if (res.status === 401 || res.status === 403) throw new AiError("auth", "The AI service rejected the API key.");
    if (res.status === 429) throw new AiError("rate_limit", "The AI service is rate limiting.");
    if (res.status === 408) throw new AiError("timeout", "The AI service timed out.");
    if (res.status >= 500) throw new AiError("unavailable", `The AI service is unavailable (${res.status}).`);
    if (!res.ok) throw new AiError("bad_output", `The AI service refused the request (${res.status}).`);
    try {
      return (await res.json()) as ChatResponse;
    } catch {
      throw new AiError("bad_output", "The AI service returned something that was not JSON.");
    }
  }

  private messages(system: string, turns: { role: string; content: string }[]) {
    return [{ role: "system", content: system }, ...turns];
  }

  async structured(req: StructuredRequest): Promise<unknown> {
    const model = req.model ?? this.o.model;
    const common = { model, max_tokens: req.maxTokens, ...(req.temperature !== undefined ? { temperature: req.temperature } : {}) };
    if (this.o.structuredMode === "json") {
      const system = `${req.system}\n\nReply with ONLY one JSON object that matches this JSON Schema, and nothing else:\n${JSON.stringify(req.tool.parameters)}`;
      const data = await this.post({ ...common, messages: this.messages(system, req.messages), response_format: { type: "json_object" } });
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new AiError("bad_output", "The model returned nothing.");
      return extractJson(content);
    }
    const data = await this.post({
      ...common,
      messages: this.messages(req.system, req.messages),
      tools: [{ type: "function", function: { name: req.tool.name, description: req.tool.description, parameters: req.tool.parameters } }],
      tool_choice: { type: "function", function: { name: req.tool.name } },
    });
    const message = data.choices?.[0]?.message;
    const args = message?.tool_calls?.[0]?.function?.arguments;
    if (args) return extractJson(args);
    // Some servers ignore tool_choice and answer in the text. Accept JSON there too.
    if (message?.content) return extractJson(message.content);
    throw new AiError("bad_output", "The model did not call the tool.");
  }

  async text(req: TextRequest): Promise<string> {
    const data = await this.post({
      model: req.model ?? this.o.model,
      max_tokens: req.maxTokens,
      ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
      messages: this.messages(req.system, req.messages),
    });
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) throw new AiError("bad_output", "The model returned nothing.");
    return content;
  }
}
