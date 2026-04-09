// src/app/(site)/standards/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import { formatDateInShanghai } from "@/lib/date";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** ✅ 站点基准（canonical/og/json-ld 都用它） */
const SITE_URL = "https://gangxintong.com";

function safeText(v: unknown) {
  return String(v ?? "").trim();
}

function clampText(v: unknown, n: number) {
  const s = safeText(v);
  if (!s) return "";
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

/** 展示兜底：把 code 规范化（不改库） */
function formatStdCode(raw: string) {
  const s = safeText(raw);
  if (!s) return "";

  const up = s.toUpperCase().replace(/\s+/g, "");
  const m = up.match(
    /^(GB\/T|GB|GBT|YB\/T|YB|JGJ|HG\/T|HG|Q\/|Q)([0-9A-Z]+)([-—_]?)([0-9]{2,4})?$/
  );
  if (!m) return s;

  const prefixRaw = m[1] || "";
  const mid = m[2] || "";
  const year = m[4] || "";
  let prefix = prefixRaw;

  if (prefix === "GBT") prefix = "GB/T";
  if (prefix === "HG") prefix = "HG";
  if (prefix === "YB") prefix = "YB";

  return year ? `${prefix} ${mid}-${year}` : `${prefix} ${mid}`;
}

export const metadata: Metadata = {
  title: "执行标准大全 | 钢信通",
  description:
    "钢材执行标准大全：带钢、板材、管材、型钢等常用国标/行业标准解读与适用范围，支持关联产品与报价查询。",
  alternates: { canonical: `${SITE_URL}/standards` },
  openGraph: {
    title: "执行标准大全 | 钢信通",
    description: "钢材执行标准大全：常用标准解读、适用范围与关联产品，帮助选型与验收。",
    url: `${SITE_URL}/standards`,
    siteName: "钢信通",
    locale: "zh_CN",
    type: "website",
    images: [
      { url: "/images/banner_home_2.webp", width: 1200, height: 630, alt: "钢信通 执行标准" },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "执行标准大全 | 钢信通",
    description: "钢材执行标准大全：常用标准解读、适用范围与关联产品。",
    images: ["/images/banner_home_2.webp"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
  keywords: ["执行标准", "钢材标准", "国标", "GB/T", "带钢标准", "管材标准", "型钢标准", "钢信通"],
};

export default async function StandardsPage() {
  const rows = await prisma.productStandard.findMany({
    select: {
      code: true,
      slug: true,
      title: true,
      summary: true,
      category: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: "desc" },
    take: 200,
  });

  const standards = (rows || []).map((s) => {
    const codeShow = formatStdCode(s.code);
    const title = safeText(s.title) || "执行标准";
    const summary = safeText(s.summary);
    const category = safeText(s.category);
    const updatedAt = s.updatedAt ? formatDateInShanghai(s.updatedAt) : "";
    const href = `/standards/${encodeURIComponent(s.slug)}`;
    return { ...s, codeShow, title, summary, category, updatedAt, href };
  });

  const canonical = `${SITE_URL}/standards`;

  // ✅ JSON-LD：CollectionPage + ItemList
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "执行标准大全",
    url: canonical,
    description:
      "钢材执行标准大全：带钢、板材、管材、型钢等常用标准解读与适用范围，支持关联产品与报价查询。",
    mainEntity: {
      "@type": "ItemList",
      itemListElement: standards.map((s, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: `${SITE_URL}/standards/${encodeURIComponent(s.slug)}`,
        name: `${s.codeShow} ${s.title}`,
      })),
    },
  };

  return (
    <div className="bg-[#f8f9fa] min-h-screen">
      <div className="max-w-6xl mx-auto px-4 py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">执行标准</h1>
          <p className="mt-2 text-sm text-gray-600">
            点击标准进入详情页（含适用范围、解读正文、关联产品列表）。
          </p>
        </div>

        {standards.length ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {standards.map((s) => {
              const desc =
                s.summary || `查看 ${s.codeShow}（${s.title}）的执行标准解读、适用范围与关联产品。`;
              return (
                <Link
                  key={s.slug}
                  href={s.href}
                  className="group bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition overflow-hidden"
                >
                  <div className="p-5">
                    <div className="text-lg font-extrabold text-gray-900 group-hover:text-blue-800 transition">
                      {s.codeShow || s.code}
                    </div>
                    <div className="mt-1 text-sm text-gray-700 font-semibold">{s.title}</div>

                    <div className="mt-3 text-sm text-gray-600 leading-7">
                      {clampText(desc, 120)}
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-3 text-xs text-gray-500">
                      <div className="flex items-center gap-2">
                        {s.category ? (
                          <span className="px-2 py-1 rounded-full bg-gray-50 border border-gray-100 font-semibold">
                            {s.category}
                          </span>
                        ) : (
                          <span className="px-2 py-1 rounded-full bg-gray-50 border border-gray-100 font-semibold">
                            标准
                          </span>
                        )}
                        {s.updatedAt ? <span className="font-mono">更新 {s.updatedAt}</span> : null}
                      </div>
                      <span className="font-bold text-blue-700 group-hover:text-blue-900">
                        查看详情 →
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-100 p-6 text-gray-600">
            暂无执行标准数据。
          </div>
        )}

        {/* JSON-LD */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </div>
    </div>
  );
}
