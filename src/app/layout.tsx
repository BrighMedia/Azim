import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

export const metadata: Metadata = { title: "SS Tradings ERP", description: "Billing, stock, parties and reports for S.S Tradings" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#14281D" };

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
