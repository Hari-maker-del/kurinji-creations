/** Database functions raise messages written for people (P0001, KC001, 42501). Anything else stays hidden. */
export function friendlyMessage(error: unknown): string | null {
  const e = error as { code?: string; message?: string } | null;
  if (!e?.message) return null;
  if (e.code === "P0001" || e.code === "KC001") return e.message;
  if (e.code === "42501") return e.message.includes("row-level security") || e.message.startsWith("permission denied") ? "You do not have access to do this." : e.message;
  if (e.code === "23505") return "That already exists. Use a different name or code.";
  if (e.code === "23514" || e.code === "23502" || e.code === "22P02") return "One of the details is missing or not valid.";
  if (e.code === "23503") return "This is still in use, so it cannot be removed.";
  return null;
}
export const errorText = (error: unknown) => friendlyMessage(error) ?? "Something went wrong. Please try again.";
