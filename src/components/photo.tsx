import Image from "next/image";
import { ImageOff } from "lucide-react";

const storage = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "\0";

/** Fills its parent. Photos in the store's own bucket are resized; links to other hosts load as they are. */
export function Photo({ src, alt, sizes, priority, className = "object-cover" }: { src?: string | null; alt: string; sizes: string; priority?: boolean; className?: string }) {
  if (!src) return <span className="absolute inset-0 grid place-items-center bg-mist text-silver"><ImageOff size={28} aria-hidden /><span className="sr-only">{alt}: no photo yet</span></span>;
  return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={className} unoptimized={!src.startsWith(storage)} />;
}
