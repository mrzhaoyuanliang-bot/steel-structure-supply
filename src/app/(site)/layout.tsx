// src/app/(site)/layout.tsx
import type { Metadata } from "next";
import ScrollToTop from "@/components/ScrollToTop";

// ✅ 关键：强制动态（避免登录态/导航栏显示被缓存）
export const dynamic = "force-dynamic";
export const revalidate = 0;

const DEFAULT_HOME_META = {
  title: "GXT Steel Hub | Steel Products & Fabrication Supply",
  description:
    "Steel structure and steel products supplier offering steel fabrication, steel buildings, warehouses, workshops, carports, and a full range of steel products including sheets, pipes, and profile steel. Send us your specs for a tailored quote.",
  keywords: [
    "steel structure",
    "steel building",
    "steel fabrication",
    "steel structure supplier",
    "China steel supplier",
    "steel warehouse",
    "steel workshop",
    "steel carport",
    "steel products",
    "steel sheets",
    "steel pipes",
    "profile steel",
  ],
};

export async function generateMetadata(): Promise<Metadata> {
  // Use fixed English metadata only — ignore DB settings and seo-meta.json
  // to prevent Chinese SEO automation content from leaking into public pages.
  const title = DEFAULT_HOME_META.title;
  const description = DEFAULT_HOME_META.description;
  const keywords = DEFAULT_HOME_META.keywords;

  return {
    metadataBase: new URL("https://mysteelhub.com"),
    title,
    description,
    keywords,
    openGraph: {
      title,
      description,
      url: "https://mysteelhub.com",
      siteName: "GXT Steel Hub",
      images: [{ url: "/images/banner.webp", width: 1200, height: 630, alt: "GXT Steel Hub steel products and fabrication" }],
      locale: "en_US",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/images/banner.webp"],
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
