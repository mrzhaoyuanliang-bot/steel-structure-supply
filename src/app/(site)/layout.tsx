// src/app/(site)/layout.tsx
import fs from "fs";
import path from "path";
import type { Metadata } from "next";
import ScrollToTop from "@/components/ScrollToTop";

// ✅ 关键：强制动态（避免登录态/导航栏显示被缓存）
export const dynamic = "force-dynamic";
export const revalidate = 0;

const DEFAULT_HOME_META = {
  title: "天津市钢信通商贸有限公司 | 方管、带钢、角钢、槽钢、H型钢报价平台",
  description:
    "提供方管、带钢、角钢、槽钢、H型钢、镀锌管、热轧带钢等天津大邱庄钢材行情报价，实时更新价格与新闻资讯。",
  keywords: [
    "方管",
    "带钢",
    "镀锌方管",
    "镀锌带钢",
    "角钢",
    "槽钢",
    "H型钢",
    "热轧带钢",
    "天津钢信通",
    "钢材报价",
    "大邱庄",
  ],
};

type SeoMetaFile = {
  home?: {
    title?: string;
    description?: string;
    keywords?: string[] | string;
  };
};

function readSeoHomeMeta() {
  const candidates = [
    path.join(process.cwd(), "public/logs/seo-meta.json"),
    path.join(process.cwd(), "public/app/seo-meta.json"),
  ];

  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue;
      const parsed = JSON.parse(fs.readFileSync(file, "utf-8")) as SeoMetaFile;
      if (parsed?.home && typeof parsed.home === "object") return parsed.home;
    } catch {
      // keep default metadata when runtime SEO data is unavailable
    }
  }

  return {};
}

function normalizeKeywords(
  value: SeoMetaFile["home"] extends infer Home
    ? Home extends { keywords?: infer Keywords }
      ? Keywords
      : never
    : never
) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === "string")
    return value
      .split(/[,，、]/)
      .map((s) => s.trim())
      .filter(Boolean);
  return DEFAULT_HOME_META.keywords;
}

export async function generateMetadata(): Promise<Metadata> {
  const homeMeta = readSeoHomeMeta();
  const title = homeMeta.title || DEFAULT_HOME_META.title;
  const description = homeMeta.description || DEFAULT_HOME_META.description;
  const keywords = normalizeKeywords(homeMeta.keywords);

  return {
    metadataBase: new URL("https://gangxintong.com"),
    title,
    description,
    keywords,
    openGraph: {
      title,
      description,
      url: "https://gangxintong.com",
      siteName: "Steel Xintong",
      images: [{ url: "/images/banner.webp", width: 1200, height: 630, alt: "钢信通首页横幅" }],
      locale: "zh_CN",
      type: "website",
    },
  };
}

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full bg-gray-50 overflow-x-hidden">
      {children}
      <ScrollToTop />
    </div>
  );
}
