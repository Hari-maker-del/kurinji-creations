import Link from "next/link";
import { CategoryArt } from "./category-art";
import { Photo } from "./photo";

/** One category as a petal: its photo when there is one, otherwise its drawing. */
export function PetalLink({ slug, name, photo, sizes = "112px" }: { slug: string; name: string; photo?: string | null; sizes?: string }) {
  return (
    <Link href={`/category/${slug}`} className="group/petal block text-center font-medium leading-tight">
      <span className="petal-block mb-3 transition-transform duration-200 group-hover/petal:-translate-y-1 group-active/petal:translate-y-0.5"><span className="petal block !bg-petal transition-colors group-hover/petal:!bg-petal-deep">
        {photo ? <Photo src={photo} alt="" sizes={sizes} /> : <span className="absolute inset-0 grid place-items-center pt-[14%]"><CategoryArt slug={slug} className="w-[62%]" /></span>}
      </span></span>
      <span className="group-hover/petal:text-sapphire group-hover/petal:underline">{name}</span>
    </Link>
  );
}
