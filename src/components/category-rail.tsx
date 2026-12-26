import Link from "next/link";
import type { CategoryNode } from "@/lib/types";
import { Photo } from "./photo";

/** Categories as petals. A category without its own photo borrows one from a product in it. */
export function CategoryRail({ categories, covers }: { categories: CategoryNode[]; covers: Map<string, string> }) {
  const list = categories.flatMap(c => {
    const kids = c.children.map(k => ({ ...k, cover: k.image_url ?? covers.get(k.name) })).filter(k => k.cover);
    return kids.length ? kids : [{ ...c, cover: c.image_url ?? covers.get(c.name) }].filter(k => k.cover);
  });
  if (list.length < 3) return null;
  return (
    <section aria-label="Shop by category" className="wrap py-7">
      <ul className="rail">
        {list.map(c => <li key={c.id} className="w-[84px] sm:w-[112px]"><Link href={`/category/${c.slug}`} className="block text-center font-medium leading-tight">
          <span className="petal relative mb-2 block"><Photo src={c.cover} alt="" sizes="112px" /></span>{c.name}</Link></li>)}
      </ul>
    </section>
  );
}
