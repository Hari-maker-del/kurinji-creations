import { HttpError, json, rateLimit, route } from "@/lib/api";
import { ask, photoBlock, textOf } from "@/lib/ai";
import { getViewer } from "@/lib/viewer";

const string = { type: "string" };
const schema = { type: "object", additionalProperties: false, required: ["is_accessory", "name", "short_description", "description", "colour", "material", "tags", "care_instructions"], properties: { is_accessory: { type: "boolean" }, name: string, short_description: string, description: string, colour: string, material: string, tags: string, care_instructions: string } };
/** Drafts listing text from a photo. The seller reviews every field; nothing is saved here. */
export const POST = route(async request => {
  const v = await getViewer(); if (!v || !(v.seller?.status === "approved" || v.can("catalogue"))) throw new HttpError(403, "Only approved sellers can use this.");
  await rateLimit(request, "ai-listing", 30, 3600);
  const reply = await ask({ schema, system: "You draft product listings for an Indian online store that sells only fashion accessories. Describe only what the photo shows, in plain Indian English. Never guess metal purity, gemstone authenticity, certification, brand, weight or size: leave material empty unless it is visually clear, and prefer words like 'gold-tone'. name: under 80 characters. short_description: one sentence under 150 characters. description: two or three short paragraphs, no headings. tags: up to 8 comma-separated search words, including common Indian names. If the photo is not a fashion accessory, set is_accessory to false and leave the rest empty.", messages: [{ role: "user", content: [await photoBlock(request), { type: "text", text: "Draft the listing for this product." }] }] });
  const { is_accessory, ...draft } = JSON.parse(textOf(reply));
  if (!is_accessory) throw new HttpError(422, "This photo does not look like an accessory. Try a clearer photo of the product.");
  return json(draft);
});
