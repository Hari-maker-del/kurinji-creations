import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { HttpError } from "./api";

/**
 * Optional AI features. They stay hidden until ANTHROPIC_API_KEY is set, and they only read public shop data or draft text:
 * none of them can place, change, pay for or refund an order.
 */
export const aiEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY);
const MODEL = "claude-opus-5-6";
export type Msg = Anthropic.Beta.BetaMessageParam;

export async function ask(input: { system: string; messages: Msg[]; tools?: Anthropic.Beta.BetaTool[]; schema?: Record<string, unknown> }) {
  if (!aiEnabled()) throw new HttpError(503, "This feature is not switched on.");
  try {
    const reply = await new Anthropic({ timeout: 50_000, maxRetries: 1 }).beta.messages.create({
      model: MODEL, max_tokens: 16000, system: input.system, messages: input.messages, ...(input.tools && { tools: input.tools }),
      output_config: { effort: "low", ...(input.schema && { format: { type: "json_schema" as const, schema: input.schema } }) },
      betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    });
    if (reply.stop_reason === "refusal") throw new HttpError(422, "We could not help with that one. Try something else.");
    if (!["end_turn", "tool_use"].includes(reply.stop_reason ?? "")) throw new HttpError(502, "That did not work. Please try again.");
    return reply;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    if (e instanceof Anthropic.RateLimitError) throw new HttpError(429, "Too many people are using this right now. Try again in a minute.");
    if (e instanceof Anthropic.APIError) { console.error("AI request failed:", e.status, e.message); throw new HttpError(502, "This feature is not available right now. Please try again later."); }
    throw e;
  }
}
export const textOf = (reply: Anthropic.Beta.BetaMessage) => reply.content.flatMap(b => (b.type === "text" ? [b.text] : [])).join("\n").trim();

const kinds = ["image/jpeg", "image/png", "image/webp"] as const;
/** Reads the photo from a form post into the block the model accepts. */
export async function photoBlock(request: Request): Promise<Anthropic.Beta.BetaImageBlockParam> {
  const file = (await request.formData()).get("photo"); const type = file instanceof File ? kinds.find(k => k === file.type) : undefined;
  if (!(file instanceof File) || !type || file.size > 4e6) throw new HttpError(400, "Use a JPG, PNG or WebP photo up to 4 MB.");
  return { type: "image", source: { type: "base64", media_type: type, data: Buffer.from(await file.arrayBuffer()).toString("base64") } };
}
