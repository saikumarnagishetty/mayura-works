import { existsSync, readdirSync } from "node:fs";
import type { NextConfig } from "next";

/** Founder photos found at build time. Until one exists, the site shows that founder's initials. */
const founderPhotos = existsSync("public/founders") ? readdirSync("public/founders").filter((f) => /\.(jpe?g|png|webp)$/i.test(f)) : [];

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null;
const supabaseOrigin = supabase ? supabase.origin : "";
const isDev = process.env.NODE_ENV === "development";

/**
 * 'unsafe-inline' scripts are needed because pages are statically rendered and Next.js writes
 * its boot data inline. 'wasm-unsafe-eval' and blob: workers are for the Draco and KTX2 decoders.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:${isDev ? " 'unsafe-eval'" : ""}`,
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabaseOrigin}`,
  "font-src 'self' data:",
  `connect-src 'self' blob: data: ${supabaseOrigin} ${supabaseOrigin.replace(/^http/, "ws")} wss://generativelanguage.googleapis.com${isDev ? " ws:" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  agentRules: false,
  poweredByHeader: false,
  reactStrictMode: true,
  devIndicators: { position: "bottom-right" },
  // the PDF invoice reads its fonts from disk, so hosting platforms must ship them with that route
  outputFileTracingIncludes: { "/api/invoices/[id]": ["./node_modules/@fontsource/jost/files/jost-latin*-{400,600}-normal.woff2", "./node_modules/@fontsource/marcellus/files/marcellus-latin-400-normal.woff2"] },
  env: { NEXT_PUBLIC_FOUNDER_PHOTOS: founderPhotos.join(",") },
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [75, 85],
    remotePatterns: supabase
      ? [{ protocol: supabase.protocol.replace(":", "") as "http" | "https", hostname: supabase.hostname, port: supabase.port, pathname: "/storage/v1/object/public/**" }]
      : [],
    dangerouslyAllowLocalIP: supabase ? ["127.0.0.1", "localhost"].includes(supabase.hostname) : false,
  },
  experimental: {
    optimizePackageImports: ["@react-three/drei", "motion", "@react-three/postprocessing"],
    // Room for 4 MB of enquiry attachments. Portal files go straight from the browser to storage.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
          ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
        ],
      },
      {
        source: "/(models|textures|decoders)/:path*",
        headers: [{ key: "Cache-Control", value: isDev ? "no-cache" : "public, max-age=3600, stale-while-revalidate=2592000" }],
      },
    ];
  },
};

export default nextConfig;
