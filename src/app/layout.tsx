// src/app/layout.tsx
import "./globals.css";
import type { Metadata, Viewport } from "next";
import ClientLayout from "./client-layout";

export const metadata: Metadata = {
  title: "天津市钢信通商贸有限公司 | 钢材信息与报价平台",
  description:
    "天津市钢信通商贸有限公司，提供方管、带钢、角钢、槽钢、镀锌带钢等产品实时报价与信息查询服务。",
  keywords: ["钢材报价", "带钢价格", "方管价格", "天津钢信通", "镀锌带钢"],
  manifest: "/manifest.json",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
  other: {
    "baidu-site-verification": "codeva-715sRmaRv2",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#15803d",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="min-h-screen bg-gray-50 overflow-x-hidden antialiased relative">
        <ClientLayout>{children}</ClientLayout>
      </body>
    </html>
  );
}
