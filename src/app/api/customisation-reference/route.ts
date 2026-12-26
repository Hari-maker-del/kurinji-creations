import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { HttpError, json, rateLimit, route } from "@/lib/api";

const types: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** A shopper's reference photo for a custom piece. The bucket is private; the order note carries a 30-day link. */
export const POST = route(async request => {
  await rateLimit(request, "reference-photo", 10, 3600);
  const file = (await request.formData()).get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Choose a photo first.");
  if (!types[file.type] || file.size > 5 * 1024 * 1024) throw new HttpError(400, "Use a JPG, PNG or WebP photo up to 5 MB.");
  const path = `${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${types[file.type]}`;
  const bucket = createAdminClient().storage.from("customisation-references");
  const { error } = await bucket.upload(path, file, { contentType: file.type });
  if (error) throw new HttpError(502, "The photo could not be uploaded. Please try again.");
  const { data } = await bucket.createSignedUrl(path, 60 * 60 * 24 * 30);
  if (!data) throw new HttpError(502, "The photo was uploaded but could not be linked. Please try again.");
  return json({ url: data.signedUrl });
});
