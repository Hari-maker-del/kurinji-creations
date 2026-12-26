import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Listing } from "@/components/listing";
import { Rating } from "@/components/product-card";
import { day } from "@/lib/format";
import { publicClient } from "@/lib/supabase/public";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const getSeller = cache(async (slug: string) => (await publicClient()?.from("sellers").select("business_name,slug,about,rating_avg,rating_count,approved_at").eq("slug", slug).eq("status", "approved").maybeSingle())?.data);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await getSeller((await params).slug);
  return s ? { title: s.business_name, description: s.about ?? `Products sold by ${s.business_name} on Kurinji Creations.`, alternates: { canonical: `/store/${s.slug}` } } : { title: "Seller not found" };
}
export default async function StorePage({ params, searchParams }: Props) {
  const s = await getSeller((await params).slug);
  if (!s) notFound();
  return (
    <div className="wrap pt-5 lg:pt-8">
      <h1>{s.business_name}</h1>
      <div className="mb-5 mt-1 flex flex-wrap gap-x-5 text-slate"><Rating rating={s.rating_avg} count={s.rating_count} />{s.approved_at && <span>Selling here since {day(s.approved_at)}</span>}</div>
      {s.about && <p className="mb-6 max-w-[65ch]">{s.about}</p>}
      <Listing params={await searchParams} fixed={{ seller: s.slug }} path={`/store/${s.slug}`} />
    </div>
  );
}
