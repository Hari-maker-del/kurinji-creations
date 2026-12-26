import { HttpError, json, rateLimit, route } from "@/lib/api";
import { ask, photoBlock, textOf } from "@/lib/ai";
import { getCategories, searchProducts } from "@/lib/catalog";

/** Photo search: describes the photo in the shop's own words, then runs the normal search. The photo is not stored by us. */
export const POST = route(async request => {
  await rateLimit(request, "photo-search", 15, 3600);
  const categories = await getCategories();
  const schema = { type: "object", additionalProperties: false, required: ["found", "category", "words", "colour"], properties: { found: { type: "boolean" }, category: { type: "string", enum: ["", ...categories.map(c => c.slug)] }, words: { type: "string" }, colour: { type: "string" } } };
  const reply = await ask({ schema, system: "You turn a photo into a search on a fashion accessories store. Look only at the accessory, never at the person wearing it. category: the closest slug, or empty. words: one to three plain words for the type of item, for example 'jhumka' or 'tote bag'. colour: one basic colour word, or empty. If there is no accessory in the photo, set found to false.", messages: [{ role: "user", content: [await photoBlock(request), { type: "text", text: "What should we search for?" }] }] });
  const r = JSON.parse(textOf(reply)) as { found: boolean; category: string; words: string; colour: string };
  if (!r.found) throw new HttpError(422, "We could not see an accessory in that photo. Try a closer one.");
  const words = r.words.slice(0, 60); const q = `${r.colour} ${words}`.trim().slice(0, 80);
  // Show the narrowest search that has results.
  for (const term of [q, words]) if (term && (await searchProducts({ q: term, limit: 1 })).total) return json({ href: `/search?q=${encodeURIComponent(term)}` });
  if (r.category) return json({ href: `/category/${r.category}` });
  return json({ href: `/search?q=${encodeURIComponent(words)}` });
});
