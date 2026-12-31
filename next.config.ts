import type { NextConfig } from "next";

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null;
const dev = process.env.NODE_ENV !== "production";

// Next.js writes inline scripts into statically rendered pages, so script-src needs 'unsafe-inline';
// the host list still stops scripts from being loaded from anywhere else.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""} https://checkout.razorpay.com`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https:${supabase ? ` ${supabase.origin}` : ""}`,
  "font-src 'self'",
  `connect-src 'self'${supabase ? ` ${supabase.origin} ${supabase.origin.replace(/^http/, "ws")}` : ""} https://*.razorpay.com`,
  `media-src 'self' https:${supabase ? ` ${supabase.origin}` : ""}`,
  "frame-src https://*.razorpay.com https://www.youtube-nocookie.com",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://*.razorpay.com",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: supabase
      ? [{ protocol: supabase.protocol.replace(":", "") as "http" | "https", hostname: supabase.hostname, port: supabase.port, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
  // The store sells only its own products, so old links to seller pages open the shop.
  async redirects() {
    return ["/sell", "/seller", "/seller/:path*", "/store/:path*"].map(source => ({ source, destination: "/shop", permanent: false }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: 'camera=(self), microphone=(self), geolocation=(), payment=(self "https://checkout.razorpay.com" "https://api.razorpay.com")' },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        ],
      },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default config;
