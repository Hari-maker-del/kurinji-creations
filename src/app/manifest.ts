import type { MetadataRoute } from "next";
import { brand } from "@/lib/brand";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: brand.name, short_name: brand.short, description: brand.tagline, start_url: "/", display: "standalone", background_color: "#ffffff", theme_color: "#10183a", lang: "en-IN", categories: ["shopping"],
    icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
    shortcuts: [{ name: "Your orders", url: "/account/orders" }, { name: "Your bag", url: "/cart" }],
  };
}
