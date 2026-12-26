import type { MetadataRoute } from "next";
import { brand } from "@/lib/brand";
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/seller", "/account", "/api/", "/cart", "/checkout", "/order/", "/login", "/wishlist/shared"] }, sitemap: `${brand.siteUrl}/sitemap.xml` };
}
