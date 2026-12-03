import type { MetadataRoute } from "next";

/** What phones, tablets and computers need to install the app with its own icon and window. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "S.S Tradings ERP",
    short_name: "SS Tradings",
    description: "Billing, stock, parties and reports for S.S Tradings",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    orientation: "any",
    background_color: "#F4F6FA",
    theme_color: "#1D5FB0",
    categories: ["business", "finance", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "New sale", short_name: "New sale", url: "/sales/new", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Parties", url: "/parties", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Stock", url: "/items", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
