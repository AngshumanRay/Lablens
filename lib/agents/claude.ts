import Anthropic from "@anthropic-ai/sdk";

let client: Anthropic | null = null;
export function anthropic(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set on the server.");
  client ??= new Anthropic({ maxRetries: 3, timeout: 10 * 60 * 1000 });
  return client;
}

export const MODEL = () => process.env.LABLENS_MODEL || "claude-sonnet-5-5";
export const CRITIC_MODEL = () => process.env.LABLENS_CRITIC_MODEL || MODEL();

export type ContentBlock = Anthropic.Messages.ContentBlockParam;

/**
 * Ask Claude to answer by calling exactly one tool whose input_schema is our output
 * schema. This gives reliably structured JSON without free-text parsing.
 */
export async function structuredCall<T>(opts: {
  model?: string;
  system: string;
  content: ContentBlock[];
  toolName: string;
  toolDescription: string;
  schema: Record<string, unknown>;
  maxTokens?: number;
}): Promise<T> {
  const stream = anthropic().messages.stream({
    model: opts.model ?? MODEL(),
    max_tokens: opts.maxTokens ?? 16000,
    system: opts.system,
    tools: [{ name: opts.toolName, description: opts.toolDescription, input_schema: opts.schema as Anthropic.Messages.Tool.InputSchema }],
    tool_choice: { type: "tool", name: opts.toolName },
    messages: [{ role: "user", content: opts.content }],
  });
  const msg = await stream.finalMessage();
  const call = msg.content.find((b) => b.type === "tool_use");
  if (!call || call.type !== "tool_use") throw new Error("The model did not return structured output.");
  if (msg.stop_reason === "max_tokens") throw new Error("The report was too long to process in one go. Try uploading fewer pages.");
  return call.input as T;
}

/* JSON-schema helpers keep schemas short and readable */
export const S = {
  str: (description?: string) => ({ type: "string", ...(description && { description }) }),
  num: (description?: string) => ({ type: ["number", "null"], ...(description && { description }) }),
  nstr: (description?: string) => ({ type: ["string", "null"], ...(description && { description }) }),
  enum: (values: string[], description?: string) => ({ type: "string", enum: values, ...(description && { description }) }),
  arr: (items: unknown, description?: string) => ({ type: "array", items, ...(description && { description }) }),
  obj: (properties: Record<string, unknown>, description?: string) => ({
    type: "object", properties, required: Object.keys(properties), additionalProperties: false, ...(description && { description }),
  }),
};
