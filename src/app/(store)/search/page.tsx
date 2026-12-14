import type { Metadata } from "next";
import Link from "next/link";
import { Listing } from "@/components/catalog/Listing";
import { parseListingParams, type RawParams } from "@/lib/listing-params";

type Props = { searchParams: Promise<RawParams> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { q } = parseListingParams(await searchParams);
  return { title: q ? `Search: ${q}` : "Search", robots: { index: false, follow: true } };
}

export default async function SearchPage({ searchParams }: Props) {
  const params = await searchParams;
  const filters = parseListingParams(params);
  return (
    <>
      <header className="ui-page-head ui-container">
        <ol className="ui-crumbs">
          <li><Link href="/">Home</Link></li>
          <li aria-current="page">Search</li>
        </ol>
        <h1 className="ui-display ui-h2">{filters.q ? <>Results for “{filters.q}”</> : "Search the collection"}</h1>
        <form action="/search" role="search" style={{ display: "flex", maxWidth: 520 }}>
          <label htmlFor="search-q" className="ui-sr">Search jewellery</label>
          <input id="search-q" name="q" className="ui-input" defaultValue={filters.q ?? ""} placeholder="Earrings, gold, festive…" maxLength={80} />
          <button className="ui-btn" type="submit">Search</button>
        </form>
      </header>
      {filters.q ? (
        <Listing basePath="/search" params={params} filters={filters} />
      ) : (
        <div className="ui-container" style={{ padding: "32px 0 72px" }}>
          <p className="ui-lede">Type a word above, or <Link href="/shop">browse the full collection</Link>.</p>
        </div>
      )}
    </>
  );
}
