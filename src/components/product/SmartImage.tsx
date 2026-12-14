import Image, { type ImageProps } from "next/image";
import { shouldOptimise } from "@/lib/images";

/** next/image that falls back to an unoptimised image for unknown hosts. */
export function SmartImage(props: ImageProps) {
  const src = typeof props.src === "string" ? props.src : null;
  return <Image {...props} unoptimized={props.unoptimized ?? (src ? !shouldOptimise(src) : false)} alt={props.alt} />;
}
