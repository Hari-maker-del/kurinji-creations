import type { Metadata } from "next";
import Link from "next/link";
import { Listing } from "@/components/catalog/Listing";
import { parseListingParams, type RawParams } from "@/lib/listing-params";

export const metadata: Metadata = {
  title: "Shop all jewellery",
  description: "Explore earrings, necklaces, rings, bangles, pendants and jewellery sets from Kurinji Creations. Prices in INR with secure checkout.",
  alternates: { canonical: "/shop" },
};

export default async function ShopPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const params = await searchParams;
  const filters = parseListingParams(params);
  return (
    <>
      <header className="ui-page-head ui-container">
        <ol className="ui-crumbs">
          <li><Link href="/">Home</Link></li>
          <li aria-current="page">Shop</li>
        </ol>
        <h1 className="ui-display ui-h1">All jewellery</h1>
      </header>
      <Listing basePath="/shop" params={params} filters={filters} />
    </>
  );
}
