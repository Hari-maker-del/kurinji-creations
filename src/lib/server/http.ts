import "server-only";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

export function jsonError(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * CSRF defence for cookie-authenticated, state-changing routes: browsers always
 * send Origin on cross-site POST/PATCH/DELETE, so require it to match our host.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Hashed client identifier: rate-limit keys never store raw IP addresses. */
export function clientFingerprint(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || request.headers.get("x-real-ip") || "unknown";
  return createHash("sha256").update(ip + "|" + (process.env.RATE_LIMIT_SALT ?? "kurinji")).digest("hex").slice(0, 32);
}

/**
 * Database-backed fixed-window rate limit (works across serverless instances).
 * Fails open if the limiter itself is unavailable so checkout is not blocked
 * by an infrastructure fault; the failure is logged.
 */
export async function rateLimit(
  admin: SupabaseClient,
  request: Request,
  bucket: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  const { data, error } = await admin.rpc("check_rate_limit", {
    p_key: `${bucket}:${clientFingerprint(request)}`,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.warn(`[rate-limit] ${bucket} limiter unavailable: ${error.code ?? "unknown"}`);
    return true;
  }
  return data === true;
}

export async function readJson(request: Request, maxBytes = 32_000): Promise<Record<string, unknown> | null> {
  const text = await request.text();
  if (text.length > maxBytes) return null;
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
