// A small, provider-independent contract for the AI calls Codrill Live makes. The interview engine only
// knows this interface; which service sits behind it is a configuration choice (see ./config.ts).

export interface ToolSpec {
  name: string;
  description: string;
  /** A JSON Schema object describing the arguments */
  parameters: Record<string, unknown>;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface StructuredRequest {
  system: string;
  messages: ChatTurn[];
  tool: ToolSpec;
  maxTokens: number;
  model?: string;
  temperature?: number;
}

export interface TextRequest {
  system: string;
  messages: ChatTurn[];
  maxTokens: number;
  model?: string;
  temperature?: number;
}

export interface AiProvider {
  readonly id: string;
  /** The model used when the request and the environment do not name one */
  readonly defaultModel: string;
  /** Force a tool call and return its arguments as parsed JSON. The caller validates the shape. */
  structured(req: StructuredRequest): Promise<unknown>;
  /** A plain text reply */
  text(req: TextRequest): Promise<string>;
}

export type AiErrorCode = "auth" | "rate_limit" | "timeout" | "unavailable" | "bad_output" | "config";

/** Every adapter turns its own failures into this, so callers handle one kind of error. */
export class AiError extends Error {
  readonly code: AiErrorCode;
  readonly retryable: boolean;
  constructor(code: AiErrorCode, message: string) {
    super(message);
    this.name = "AiError";
    this.code = code;
    this.retryable = code === "rate_limit" || code === "timeout" || code === "unavailable" || code === "bad_output";
  }
}

/** The message a person sees. Never includes keys, URLs or raw provider text. */
export function publicMessage(err: unknown): string {
  if (err instanceof AiError) {
    switch (err.code) {
      case "rate_limit":
        return "The interviewer is busy right now. Try again in a moment.";
      case "timeout":
        return "The interviewer took too long to answer. Try again.";
      case "auth":
      case "config":
        return "The interviewer isn't set up correctly on this server.";
      default:
        return "The interviewer couldn't answer. Try again.";
    }
  }
  return "The interviewer couldn't answer. Try again.";
}

/** Pull a JSON object out of text that may have prose or a code fence around it. */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // fall through to look for an object inside the text
  }
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try {
      return JSON.parse(fenced[1]);
    } catch {
      // keep looking
    }
  }
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      // give up below
    }
  }
  throw new AiError("bad_output", "The model did not return valid JSON.");
}
