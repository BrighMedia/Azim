import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["postgres"],
  images: { unoptimized: true }, // the app shows no photos, so the image optimiser (sharp) is never used
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
};

export default nextConfig;
