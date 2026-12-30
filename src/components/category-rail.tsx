import Link from "next/link";
import type { CategoryNode } from "@/lib/types";
import { PetalLink } from "./petal-link";

/** Categories as petals. Those with products come first, showing one; a shop with few products shows the main categories instead. */
export function CategoryRail({ categories, covers }: { categories: CategoryNode[]; covers: Map<string, string> }) {
  const stocked = categories.flatMap(c => c.children).map(c => ({ ...c, cover: c.image_url ?? covers.get(c.name) })).filter(c => c.cover);
  const list = stocked.length >= 6 ? stocked : categories.map(c => ({ ...c, cover: c.image_url ?? undefined }));
  return (
    <section aria-label="Shop by category" className="wrap pb-5 pt-4 lg:py-6">
      <ul className="rail lg:justify-between">
        {list.slice(0, 11).map(c => <li key={c.id} className="w-[84px] sm:w-[112px]"><PetalLink slug={c.slug} name={c.name} photo={c.cover} /></li>)}
        <li className="w-[84px] sm:w-[112px]"><Link href="/categories" className="block text-center font-medium leading-tight hover:underline"><span className="petal-block mb-3 [--petal-edge:#0f2163]"><span className="petal grid place-items-center !bg-sapphire pt-3 text-white">All</span></span>See every category</Link></li>
      </ul>
    </section>
  );
}
