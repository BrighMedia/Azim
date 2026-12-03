import type { NextConfig } from "next";

const securityHeaders = [
  // Only this app may frame itself (printing uses a hidden same-site frame). Other sites cannot embed it.
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The printer pages need USB; everything else a shop app never uses is off.
  { key: "Permissions-Policy", value: "usb=(self), camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The service worker must always be re-checked so app updates reach installed copies at once.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
  serverExternalPackages: ["postgres"],
  images: { unoptimized: true }, // the app shows no photos, so the image optimiser (sharp) is never used
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
    // Going back to a page you just saw is instant: its data is reused for 30 seconds. Saving anything refreshes it at once.
    staleTimes: { dynamic: 30, static: 180 },
  },
};

export default nextConfig;
