import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" }, // nobody can embed the app in another site
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The printer pages need USB and Bluetooth; everything else a shop app never uses is off.
  { key: "Permissions-Policy", value: "usb=(self), bluetooth=(self), camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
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
