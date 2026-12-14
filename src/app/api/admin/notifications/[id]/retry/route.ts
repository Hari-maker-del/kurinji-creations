import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/auth";
import { isSameOrigin, jsonError } from "@/lib/server/http";
import { retryOrderNotification } from "@/lib/notifications/order-email";
import { isUuid } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  if (!isUuid(id)) return jsonError("Invalid notification.", 400);
  try {
    const result = await retryOrderNotification(auth.admin, id);
    return NextResponse.json({ success: Boolean(result.sent), result });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to retry notification.", 400);
  }
}
