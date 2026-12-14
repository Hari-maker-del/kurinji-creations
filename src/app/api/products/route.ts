import { NextResponse } from "next/server";
import { getProductsByIds } from "@/lib/catalog";
import { isUuid } from "@/lib/validation";

/** Public product lookup for the bag, wishlist and recently-viewed lists. */
export async function GET(request: Request) {
  const ids = (new URL(request.url).searchParams.get("ids") ?? "").split(",").filter(isUuid).slice(0, 60);
  const { data, error } = await getProductsByIds(ids);
  if (error) return NextResponse.json({ error }, { status: 503 });
  return NextResponse.json(
    {
      products: data.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        pricePaise: p.pricePaise,
        compareAtPaise: p.compareAtPaise,
        stock: p.stock,
        category: p.category?.name ?? null,
        image: p.images[0]?.url ?? null,
        imageAlt: p.images[0]?.alt ?? p.name,
        variants: p.variants.map((v) => ({ id: v.id, name: v.name, pricePaise: v.pricePaise, stock: v.stock })),
      })),
    },
    { headers: { "Cache-Control": "public, max-age=30, s-maxage=60" } },
  );
}
