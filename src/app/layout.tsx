import type { Metadata, Viewport } from "next";
import { Inter, Italiana } from "next/font/google";
import { StoreProvider } from "@/components/store/StoreProvider";
import { BRAND, SITE_URL } from "@/lib/env";
import "./globals.css";
import "./storefront.css";

const display = Italiana({ subsets: ["latin"], weight: "400", variable: "--font-display", display: "swap" });
const body = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });

const description =
  "Kurinji Creations — premium women's jewellery: earrings, necklaces, rings, bangles and festive sets, thoughtfully chosen and delivered across India.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${BRAND.name} | Premium Women's Jewellery`, template: `%s | ${BRAND.name}` },
  description,
  applicationName: BRAND.name,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: BRAND.name,
    locale: "en_IN",
    url: "/",
    title: `${BRAND.name} | Premium Women's Jewellery`,
    description,
    images: [{ url: BRAND.logo, width: 1076, height: 1232, alt: BRAND.name }],
  },
  twitter: { card: "summary_large_image" },
  verification: {
    google: "xW5wWg01CH9ZW2vRRp03KUCm4L78W4vtl7uutqOwjOU",
  },
  icons: {
    icon: BRAND.logo,
    apple: BRAND.logo,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#faf7f2",
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: BRAND.name,
  url: SITE_URL,
  logo: `${SITE_URL}${BRAND.logo}`,
  sameAs: [BRAND.instagramUrl],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${display.variable} ${body.variable}`}>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd).replace(/</g, "\\u003c") }} />
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
