// src/app/layout.tsx
import "./globals.css";
import type { Metadata, Viewport } from "next";
import ClientLayout from "./client-layout";

export const metadata: Metadata = {
  title: "GXT Steel Hub | Steel Products & Fabrication Supply",
  description:
    "Steel structure and steel products supplier offering steel fabrication, steel building solutions, steel sheets, pipes, and profile steel. Send us your specs for a tailored quote.",
  keywords: [
    "steel structure",
    "steel building",
    "steel fabrication",
    "steel products supplier",
    "China steel supplier",
  ],
  manifest: "/manifest.json",
  icons: {
    icon: "/logo.png",
    apple: "/icons/gxt-icon-192-v1.png",
  },
  verification: process.env.GOOGLE_SITE_VERIFICATION
    ? { google: process.env.GOOGLE_SITE_VERIFICATION }
    : undefined,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#111827",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-gray-50 overflow-x-hidden antialiased relative">
        <ClientLayout>{children}</ClientLayout>
      </body>
    </html>
  );
}
