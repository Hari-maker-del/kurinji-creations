import Image from "next/image";
import { CategoryArt } from "./category-art";

const storage = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "\0";

/** Fills its parent, and shows the kurinji flower until there is a photo. Photos in the store's own bucket are resized; links to other hosts load as they are. */
export function Photo({ src, alt, sizes, priority, className = "object-cover" }: { src?: string | null; alt: string; sizes: string; priority?: boolean; className?: string }) {
  if (!src) return <span className="absolute inset-0 grid place-items-center bg-mist"><CategoryArt slug="" className="w-2/5 max-w-28 opacity-35" /><span className="sr-only">{alt}: no photo yet</span></span>;
  return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={className} unoptimized={!src.startsWith(storage)} />;
}
