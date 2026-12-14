import { NextResponse } from "next/server";
import { getProductsByIds } from "@/lib/catalog";
import { isUuid } from "@/lib/validation";

/** Public product lookup for the bag, wishlist and recently-viewed lists. */
export async function GET(request: Request) {
  const ids = (new URL(request.url).searchParams.get("ids") ?? "").split(",").filter(isUuid).slice(0, 60);
  const { data, error } = await getProductsByIds(ids);
  if (error) return NextResponse.json({ error }, { status: 503 });
  return NextResponse.json(
    // Long-form text is not needed by list views.
    { products: data.map((product) => ({ ...product, description: null, care: null })) },
    { headers: { "Cache-Control": "public, max-age=30, s-maxage=60" } },
  );
}
