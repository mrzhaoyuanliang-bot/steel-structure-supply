// src/app/(site)/layout.tsx
import type { Metadata } from "next";
import { getDynamicMeta } from "@/utils/seo";
import ScrollToTop from "@/components/ScrollToTop";

// ✅ 关键：强制动态（避免登录态/导航栏显示被缓存）
export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  metadataBase: new URL("https://gangxintong.com"),
  ...getDynamicMeta(),
  openGraph: {
    title: "天津市钢信通商贸有限公司 | 方管、带钢、角钢、槽钢、H型钢报价平台",
    description:
      "提供方管、带钢、角钢、槽钢、H型钢、镀锌管、热轧带钢等天津大邱庄钢材行情报价，实时更新价格与新闻资讯。",
    url: "https://gangxintong.com",
    siteName: "Steel Xintong",
    images: [{ url: "/images/banner.webp", width: 1200, height: 630, alt: "钢信通首页横幅" }],
    locale: "zh_CN",
    type: "website",
  },
  keywords:
    "方管, 带钢, 镀锌方管, 镀锌带钢, 角钢, 槽钢, H型钢, 热轧带钢, 天津钢信通, 钢材报价, 大邱庄",
};

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full bg-gray-50 overflow-x-hidden">
      {children}
      <ScrollToTop />
    </div>
  );
}
