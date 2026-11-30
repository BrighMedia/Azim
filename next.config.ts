import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["postgres"],
  images: { unoptimized: true }, // the app shows no photos, so the image optimiser (sharp) is never used
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
    // Going back to a page you just saw is instant: its data is reused for 30 seconds. Saving anything refreshes it at once.
    staleTimes: { dynamic: 30, static: 180 },
  },
};

export default nextConfig;
