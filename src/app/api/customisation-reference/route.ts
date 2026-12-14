import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSameOrigin, rateLimit } from "@/lib/server/http";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({error:"Reference uploads are temporarily unavailable."},{status:503});
    if (!isSameOrigin(request)) return NextResponse.json({error:"Invalid request origin."},{status:403});
    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > 6 * 1024 * 1024) return NextResponse.json({error:"Use a JPG, PNG or WebP image up to 5 MB."},{status:413});
    const admin = createAdminClient();
    if (!(await rateLimit(admin, request, "reference-upload", 10, 3600))) return NextResponse.json({error:"Too many uploads. Please try again later."},{status:429});
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({error:"Choose an image first."},{status:400});
    const allowed = new Set(["image/jpeg","image/png","image/webp"]);
    if (!allowed.has(file.type) || file.size > 5 * 1024 * 1024) return NextResponse.json({error:"Use a JPG, PNG or WebP image up to 5 MB."},{status:400});
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = new Date().toISOString().slice(0,10) + "/" + randomUUID() + "." + ext;
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!hasImageSignature(bytes, file.type)) return NextResponse.json({error:"This file does not look like a valid image."},{status:400});
    const {error:uploadError} = await admin.storage.from("customisation-references").upload(path, bytes, {contentType:file.type,upsert:false});
    if (uploadError) return NextResponse.json({error:"Could not upload the reference image. Please try again."},{status:500});
    const {data:signed,error:signedError} = await admin.storage.from("customisation-references").createSignedUrl(path,60*60*24*30);
    if (signedError || !signed?.signedUrl) return NextResponse.json({error:"Image uploaded but its preview link could not be created."},{status:500});
    return NextResponse.json({path,url:signed.signedUrl});
  } catch {
    return NextResponse.json({error:"Unable to upload this image."},{status:500});
  }
}

/** Checks magic bytes so a renamed non-image file is rejected even if its MIME type claims otherwise. */
function hasImageSignature(bytes: Uint8Array, type: string): boolean {
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (type === "image/webp") return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return false;
}
