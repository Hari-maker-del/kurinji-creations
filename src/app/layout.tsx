import type { Metadata, Viewport } from "next";
import "./globals.css";
import { fonts } from "@/fonts";
import { brand } from "@/lib/brand";
import { Going } from "@/components/shell/going";
import { ServiceWorker } from "@/components/shell/service-worker";

export const metadata: Metadata = {
  metadataBase: new URL(brand.siteUrl),
  title: { default: `${brand.name}: jewellery and accessories`, template: `%s | ${brand.name}` },
  description: `${brand.tagline}. Earrings, necklaces, bags, watches and more, delivered across India.`,
  applicationName: brand.name,
  verification: { google: "xW5wWg01CH9ZW2vRRp03KUCm4L78W4vtl7uutqOwjOU" },
  icons: { apple: "/icons/apple-180.png" },
  appleWebApp: { capable: true, title: brand.short, statusBarStyle: "default" },
  openGraph: { siteName: brand.name, type: "website", locale: "en_IN", images: [{ url: "/brand/share.png", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#10183a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en-IN" className={fonts}><body><Going />{children}<ServiceWorker /></body></html>;
}
