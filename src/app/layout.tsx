import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "SS Tradings ERP", description: "Billing, stock, parties and reports for S.S Tradings" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#14281D" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
