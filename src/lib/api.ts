import "server-only";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { User } from "@supabase/supabase-js";
import { createClient } from "./supabase/server";
import { createAdminClient } from "./supabase/admin";
import { friendlyMessage } from "./errors";

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Wraps a route handler so every failure becomes one short JSON message and nothing internal leaks. */
export function route<C = unknown>(fn: (request: Request, context: C) => Promise<Response>) {
  return async (request: Request, context: C) => {
    try { return await fn(request, context); }
    catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      if (error instanceof ZodError) return json({ error: error.issues[0]?.message ?? "Check the details and try again." }, 400);
      if (error instanceof SyntaxError) return json({ error: "The request could not be read." }, 400);
      const known = friendlyMessage(error);
      if (known) return json({ error: known, code: (error as { code?: string }).code }, 400);
      console.error(error);
      return json({ error: "Something went wrong on our side. Please try again." }, 500);
    }
  };
}

/** Counts attempts per visitor in the database, so limits hold across server instances. */
export async function rateLimit(request: Request, action: string, max: number, seconds: number, who?: string) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const key = `${action}:${who ?? createHash("sha256").update(ip).digest("hex").slice(0, 24)}`;
  const { data, error } = await createAdminClient().rpc("hit_rate_limit", { p_key: key, p_max: max, p_seconds: seconds });
  if (error) throw error;
  if (!data) throw new HttpError(429, "Too many attempts. Wait a few minutes and try again.");
}

export async function currentUser(): Promise<User | null> {
  const db = await createClient();
  return (await db.auth.getUser()).data.user;
}

export async function requireStaff(permission: string) {
  const db = await createClient();
  const user = (await db.auth.getUser()).data.user;
  if (!user) throw new HttpError(401, "Sign in to continue.");
  const { data } = await db.rpc("has_perm", { p: permission });
  if (!data) throw new HttpError(403, "Your role does not allow this.");
  return { user, db };
}

export const uuid = (value: string) => {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) throw new HttpError(400, "That link is not valid.");
  return value;
};
