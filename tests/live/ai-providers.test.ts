import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { OpenAiCompatibleProvider } from "@/lib/ai/openaiCompatible";
import { AnthropicProvider, type AnthropicLike } from "@/lib/ai/anthropic";
import { GroqProvider } from "@/lib/ai/groq";
import { ANTHROPIC_DEFAULT_MODEL, createProvider, getLiveAiConfig } from "@/lib/ai/config";
import { AiError, extractJson, publicMessage } from "@/lib/ai/types";

const tool = { name: "submit_turn", description: "d", parameters: { type: "object", properties: { message: { type: "string" } }, required: ["message"] } };
const req = { system: "SYS", messages: [{ role: "user" as const, content: "hi" }], tool, maxTokens: 300 };

// --------------------------------------------------------------------------- a real local HTTP server
let server: http.Server;
let base = "";
const seen: { url: string; auth: string | undefined; body: Record<string, unknown> }[] = [];
let mode: "tool" | "content-json" | "content-text" | "401" | "429" | "500" | "slow" | "garbage" = "tool";

beforeAll(async () => {
  server = http.createServer((rq, rs) => {
    let raw = "";
    rq.on("data", (c) => (raw += c));
    rq.on("end", () => {
      seen.push({ url: rq.url ?? "", auth: rq.headers.authorization, body: raw ? JSON.parse(raw) : {} });
      const send = (status: number, body: unknown) => {
        rs.writeHead(status, { "Content-Type": "application/json" });
        rs.end(typeof body === "string" ? body : JSON.stringify(body));
      };
      if (mode === "401") return send(401, { error: "bad key" });
      if (mode === "429") return send(429, { error: "slow down" });
      if (mode === "500") return send(503, { error: "down" });
      if (mode === "garbage") return send(200, "<html>not json</html>");
      if (mode === "slow") return void setTimeout(() => send(200, {}), 600);
      if (mode === "content-json") return send(200, { choices: [{ message: { content: 'Sure:\n```json\n{"message":"from content"}\n```' } }] });
      if (mode === "content-text") return send(200, { choices: [{ message: { content: "Just a plain reply." } }] });
      return send(200, { choices: [{ message: { content: null, tool_calls: [{ function: { arguments: '{"message":"from tool"}' } }] } }] });
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const openai = (over: Partial<ConstructorParameters<typeof OpenAiCompatibleProvider>[0]> = {}) =>
  new OpenAiCompatibleProvider({ baseUrl: base, apiKey: "sk-test", model: "m1", timeoutMs: 2000, ...over });

describe("OpenAI-compatible adapter (against a real local server)", () => {
  it("sends a forced tool call with the key and the model, and returns the parsed arguments", async () => {
    mode = "tool";
    seen.length = 0;
    expect(await openai().structured({ ...req, model: "override", temperature: 0.2 })).toEqual({ message: "from tool" });
    const s = seen[0];
    expect(s.url).toBe("/v1/chat/completions");
    expect(s.auth).toBe("Bearer sk-test");
    expect(s.body.model).toBe("override");
    expect(s.body.max_tokens).toBe(300);
    expect(s.body.temperature).toBe(0.2);
    expect((s.body.messages as { role: string }[])[0]).toMatchObject({ role: "system", content: "SYS" });
    expect(s.body.tool_choice).toEqual({ type: "function", function: { name: "submit_turn" } });
  });

  it("accepts JSON in the text for servers that ignore tool_choice, including inside a code fence", async () => {
    mode = "content-json";
    expect(await openai().structured(req)).toEqual({ message: "from content" });
  });

  it("json mode puts the schema in the prompt and asks for a JSON object", async () => {
    mode = "content-json";
    seen.length = 0;
    await openai({ structuredMode: "json" }).structured(req);
    expect(seen[0].body.response_format).toEqual({ type: "json_object" });
    expect(JSON.stringify(seen[0].body.messages)).toContain("JSON Schema");
    expect(seen[0].body.tools).toBeUndefined();
  });

  it("returns plain text, and sends no Authorization header when there is no key (local servers)", async () => {
    mode = "content-text";
    seen.length = 0;
    expect(await openai({ apiKey: undefined }).text({ system: "s", messages: [], maxTokens: 50 })).toBe("Just a plain reply.");
    expect(seen[0].auth).toBeUndefined();
  });

  it("maps failures to one error type, without leaking provider text", async () => {
    const code = async (m: typeof mode) => {
      mode = m;
      try {
        await openai().structured(req);
      } catch (e) {
        expect(e).toBeInstanceOf(AiError);
        expect((e as Error).message).not.toMatch(/bad key|slow down|<html>/);
        return (e as AiError).code;
      }
    };
    expect(await code("401")).toBe("auth");
    expect(await code("429")).toBe("rate_limit");
    expect(await code("500")).toBe("unavailable");
    expect(await code("garbage")).toBe("bad_output");
  });

  it("times out instead of hanging", async () => {
    mode = "slow";
    await expect(openai({ timeoutMs: 100 }).structured(req)).rejects.toMatchObject({ code: "timeout" });
  });

  it("reports an unreachable server as unavailable", async () => {
    await expect(openai({ baseUrl: "http://127.0.0.1:1/v1" }).structured(req)).rejects.toMatchObject({ code: "unavailable" });
  });
});

// ------------------------------------------------------------------------------------------- Anthropic
describe("Anthropic adapter", () => {
  const fake = (res: unknown, calls: Record<string, unknown>[] = []): AnthropicLike => ({
    messages: {
      create: async (p) => {
        calls.push(p);
        if (res instanceof Error) throw res;
        return res as { content: { type: string; text?: string; input?: unknown }[] };
      },
    },
  });

  it("forces tool use and returns the tool input", async () => {
    const calls: Record<string, unknown>[] = [];
    const p = new AnthropicProvider({ model: "claude-x", timeoutMs: 1000, client: fake({ content: [{ type: "text", text: "ignored" }, { type: "tool_use", input: { message: "hello" } }] }, calls) });
    expect(await p.structured({ ...req, model: "claude-y" })).toEqual({ message: "hello" });
    expect(calls[0]).toMatchObject({ model: "claude-y", max_tokens: 300, system: "SYS", tool_choice: { type: "tool", name: "submit_turn" } });
    expect((calls[0].tools as { input_schema: unknown }[])[0].input_schema).toEqual(tool.parameters);
  });

  it("defaults to the configured model, and joins text blocks for plain replies", async () => {
    const calls: Record<string, unknown>[] = [];
    const p = new AnthropicProvider({ model: "claude-x", timeoutMs: 1000, client: fake({ content: [{ type: "text", text: "Hello " }, { type: "text", text: "there" }] }, calls) });
    expect(await p.text({ system: "s", messages: [], maxTokens: 10 })).toBe("Hello there");
    expect(calls[0].model).toBe("claude-x");
  });

  it("maps SDK errors, and says plainly when the key is missing", async () => {
    const err = (status: number) => Object.assign(new Error("secret provider text"), { status });
    for (const [status, code] of [[401, "auth"], [429, "rate_limit"], [503, "unavailable"], [400, "bad_output"]] as const) {
      const p = new AnthropicProvider({ model: "m", timeoutMs: 1, client: fake(err(status)) });
      await expect(p.structured(req)).rejects.toMatchObject({ code });
    }
    await expect(new AnthropicProvider({ model: "m", timeoutMs: 1, client: fake({ content: [{ type: "text", text: "no tool" }] }) }).structured(req)).rejects.toMatchObject({ code: "bad_output" });
    await expect(new AnthropicProvider({ model: "m", timeoutMs: 1 }).structured(req)).rejects.toMatchObject({ code: "config" });
  });
});

// ---------------------------------------------------------------------------------------------- Groq
describe("Groq adapter (reuses the existing integration)", () => {
  it("passes the request through, including the model override", async () => {
    const seenArgs: Record<string, unknown>[] = [];
    const p = new GroqProvider({
      structured: (async (o: Record<string, unknown>) => (seenArgs.push(o), { message: "ok" })) as never,
      chat: (async (o: Record<string, unknown>) => (seenArgs.push(o), "plain")) as never,
    });
    expect(await p.structured({ ...req, model: "my-model" })).toEqual({ message: "ok" });
    expect(await p.text({ system: "s", messages: [], maxTokens: 5 })).toBe("plain");
    expect(seenArgs[0]).toMatchObject({ model: "my-model", maxTokens: 300 });
  });

  it("turns Groq failures into AiError", async () => {
    const boom = (msg: string) => new GroqProvider({ structured: (async () => { throw new Error(msg); }) as never });
    await expect(boom("Groq is rate-limiting this key right now").structured(req)).rejects.toMatchObject({ code: "rate_limit" });
    await expect(boom("The Groq API key is invalid.").structured(req)).rejects.toMatchObject({ code: "auth" });
    await expect(boom("GROQ_API_KEY is not set. Add it").structured(req)).rejects.toMatchObject({ code: "config" });
  });
});

// ------------------------------------------------------------------------------------------- config
describe("configuration", () => {
  it("defaults to Groq with sane limits, and clamps what is configured", () => {
    const d = getLiveAiConfig({});
    expect(d).toMatchObject({ provider: "groq", timeoutMs: 30000, maxOutputTokens: 900, maxTurns: 80, structuredMode: "tools" });
    const c = getLiveAiConfig({ LIVE_AI_TIMEOUT_MS: "999999", LIVE_AI_MAX_TOKENS: "10", LIVE_MAX_TURNS: "abc", LIVE_AI_TEMPERATURE: "9" });
    expect(c).toMatchObject({ timeoutMs: 120000, maxOutputTokens: 200, maxTurns: 80, temperature: 1.5 });
  });

  it("rejects an unknown provider, and requires a base URL and model for openai-compatible", () => {
    expect(() => getLiveAiConfig({ LIVE_AI_PROVIDER: "skynet" })).toThrow(/must be one of/);
    expect(() => createProvider(getLiveAiConfig({ LIVE_AI_PROVIDER: "openai-compatible" }), {})).toThrow(/LIVE_AI_BASE_URL/);
    expect(() => createProvider(getLiveAiConfig({ LIVE_AI_PROVIDER: "openai-compatible", LIVE_AI_BASE_URL: "http://x/v1" }), {})).toThrow(/LIVE_AI_MODEL/);
  });

  it("builds each provider, using the right defaults", () => {
    expect(createProvider(getLiveAiConfig({}), {}).id).toBe("groq");
    const a = createProvider(getLiveAiConfig({ LIVE_AI_PROVIDER: "anthropic" }), { ANTHROPIC_API_KEY: "k" });
    expect(a.id).toBe("anthropic");
    expect(a.defaultModel).toBe(ANTHROPIC_DEFAULT_MODEL);
    const o = createProvider(getLiveAiConfig({ LIVE_AI_PROVIDER: "openai-compatible", LIVE_AI_BASE_URL: "http://localhost:11434/v1", LIVE_AI_MODEL: "llama3" }), {});
    expect(o).toMatchObject({ id: "openai-compatible", defaultModel: "llama3" });
  });
});

describe("helpers", () => {
  it("extracts JSON from prose and fences, and refuses text with none", () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
    expect(extractJson('Here you go: {"a":2} thanks')).toEqual({ a: 2 });
    expect(() => extractJson("no json here")).toThrow(AiError);
  });

  it("gives people a safe message that never includes provider text, keys or URLs", () => {
    for (const code of ["auth", "rate_limit", "timeout", "unavailable", "bad_output", "config"] as const) {
      const m = publicMessage(new AiError(code, "sk-secret https://internal.example key=abc"));
      expect(m).not.toMatch(/sk-|https?:|key=/);
    }
    expect(publicMessage(new Error("boom: sk-123"))).not.toMatch(/sk-/);
  });
});
