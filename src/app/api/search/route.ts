import { NextResponse } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";

/** Search-as-you-type suggestions backed by the search_products database function. */
export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ results: [] });
  const supabase = createPublicClient();
  if (!supabase) return NextResponse.json({ results: [], error: "Search is unavailable." }, { status: 503 });
  const { data, error } = await supabase.rpc("search_products", { p_query: q, p_limit: 8 });
  if (error) return NextResponse.json({ results: [], error: "Search is unavailable." }, { status: 503 });
  return NextResponse.json(
    {
      results: (data ?? []).map((row: Record<string, unknown>) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        pricePaise: row.price_paise,
        compareAtPaise: row.compare_at_price_paise,
        inStock: Number(row.stock_quantity) > 0,
        category: row.category_name,
        image: row.image_url,
      })),
    },
    { headers: { "Cache-Control": "public, max-age=30, s-maxage=60" } },
  );
}
