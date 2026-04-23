// src/app/(site)/weights/[slug]/page.tsx
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { formatDateInShanghai } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import WeightsHelpSection from "@/components/weights/WeightsHelpSection";
import WeightsModeTabs from "@/components/weights/WeightsModeTabs";
import WeightCalculatorClient from "./WeightCalculatorClient";

interface WeightConfig {
  type?: string;
  defaults?: {
    L_m?: number;
  };
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
};

function safeText(v: unknown) {
  return String(v ?? "").trim();
}

function clampText(v: unknown, n: number) {
  const s = safeText(v);
  if (!s) return "";
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

function buildCanonical(slug: string) {
  const BASE = "https://gangxintong.com";
  return `${BASE}/weights/${encodeURIComponent(slug)}`;
}

type WeightFormulaPageRow = {
  id: number;
  slug: string;
  title: string | null;
  summary: string | null;
  contentMd: string | null;
  configJson: Record<string, unknown> | null;
  createdAt: Date | null;
  updatedAt: Date | null;
};

type WeightMappingRow = {
  productCode: string;
  displayUnit: "METER" | "PIECE" | string;
  defaultLenM: number | null;
};

async function fetchWeightPageBySlug(slug: string): Promise<WeightFormulaPageRow | null> {
  const rows = await prisma.$queryRaw<WeightFormulaPageRow[]>`
    SELECT
      id, slug, title, summary, contentMd, configJson, createdAt, updatedAt
    FROM weight_formula_page
    WHERE slug = ${slug}
    LIMIT 1
  `;
  return rows?.[0] || null;
}

async function fetchMappingsByPageSlug(slug: string): Promise<WeightMappingRow[]> {
  const rows = await prisma.$queryRaw<WeightMappingRow[]>`
    SELECT
      productCode,
      displayUnit,
      defaultLenM
    FROM product_weight_mapping
    WHERE pageSlug = ${slug}
    ORDER BY productCode ASC
  `;
  return Array.isArray(rows) ? rows : [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const slugText = safeText(slug);
  if (!slugText) return { title: "重量计算未找到" };

  const page = await fetchWeightPageBySlug(slugText);
  if (!page) return { title: "重量计算未找到" };

  const title = safeText(page.title) || "重量计算";
  const summary = safeText(page.summary);
  const canonical = buildCanonical(slugText);

  const desc =
    summary ||
    "钢材重量理论计算：支持带钢/卷板米重、圆管支重、方管支重、矩形管支重、型钢理论表快速查询等。";

  return {
    title: `${title} | 钢信通`,
    description: clampText(desc, 150),
    alternates: { canonical },
    openGraph: {
      title,
      description: clampText(desc, 180),
      url: canonical,
      siteName: "钢信通",
      images: [{ url: "/images/banner_home_2.webp" }],
      type: "article",
    },
  };
}

export default async function WeightPage({ params }: Props) {
  const { slug } = await params;
  const slugText = safeText(slug);
  if (!slugText) notFound();

  const page = await fetchWeightPageBySlug(slugText);
  if (!page) notFound();

  const mappings = await fetchMappingsByPageSlug(slugText);

  const title = safeText(page.title) || "重量计算";
  const summary = safeText(page.summary);
  const contentMd = safeText(page.contentMd);
  const canonical = buildCanonical(slugText);
  const calculatorType = safeText((page.configJson as WeightConfig | null)?.type);
  const isSteelSectionPage =
    calculatorType === "section_table" || slugText === "weight-steel-section";

  const updatedAt = page.updatedAt ? formatDateInShanghai(page.updatedAt) : "";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: title,
    description:
      summary || "钢材重量理论计算与快速查询：支持多品类重量计算、公式说明、以及型钢理论表查询。",
    url: canonical,
    dateModified: page.updatedAt ? new Date(page.updatedAt).toISOString() : undefined,
    author: { "@type": "Organization", name: "天津市钢信通商贸有限公司" },
    publisher: {
      "@type": "Organization",
      name: "天津市钢信通商贸有限公司",
      url: "https://gangxintong.com",
    },
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "首页", item: "https://gangxintong.com" },
        {
          "@type": "ListItem",
          position: 2,
          name: "重量计算",
          item: "https://gangxintong.com/weights",
        },
        { "@type": "ListItem", position: 3, name: title, item: canonical },
      ],
    },
  };

  return (
    <div className="bg-[#f8f9fa] min-h-screen">
      <div className="max-w-6xl mx-auto px-4 py-8 lg:py-10">
        {isSteelSectionPage ? (
          <div className="text-center mb-10">
            <h1 className="text-3xl lg:text-4xl font-extrabold text-gray-900 mb-4">
              型钢理论重量表
            </h1>
            <p className="text-base text-gray-600 max-w-3xl mx-auto">
              保持型钢查表逻辑，适合角钢、槽钢、工字钢、H 型钢等业务场景快速查询理论米重。
            </p>
          </div>
        ) : null}

        {isSteelSectionPage ? <WeightsModeTabs active="profile" /> : null}

        {isSteelSectionPage ? (
          <WeightCalculatorClient slug={slugText} configJson={page.configJson as WeightConfig} />
        ) : (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            {/* Header */}
            <div className="p-6 lg:p-8 border-b border-gray-100">
              <div className="flex flex-wrap gap-2 items-center mb-4">
                <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">
                  重量计算
                </span>
                {updatedAt ? (
                  <span className="text-[11px] text-gray-400 font-mono">更新日期：{updatedAt}</span>
                ) : null}
                <span className="text-[11px] text-gray-400 font-mono">slug: {page.slug}</span>
              </div>

              {!isSteelSectionPage ? (
                <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight text-gray-900">
                  {title}
                </h1>
              ) : (
                <div className="text-2xl lg:text-3xl font-extrabold tracking-tight text-gray-900">
                  {title}
                </div>
              )}

              {summary ? <p className="mt-3 text-sm text-gray-600 leading-7">{summary}</p> : null}

              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/prices"
                  className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-md shadow-amber-100 transition"
                >
                  去查价格
                </Link>
                <Link
                  href="/products"
                  className="inline-flex items-center justify-center px-4 py-2 rounded-xl border border-gray-200 bg-white hover:border-blue-200 hover:text-blue-700 text-gray-700 font-bold text-sm transition"
                >
                  返回产品中心
                </Link>
              </div>
            </div>

            {/* Calculator */}
            <div className="p-6 lg:p-8">
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
                <div className={isSteelSectionPage ? "lg:col-span-4" : "lg:col-span-3"}>
                  <div className="rounded-2xl border border-gray-100 bg-white p-5 lg:p-6 shadow-sm">
                    <div className="flex items-start justify-between gap-4 mb-4">
                      <div>
                        <div className="text-sm font-extrabold text-gray-900">
                          {isSteelSectionPage ? "型钢快速查表" : "快速计算"}
                        </div>
                        <div className="text-xs text-gray-500 mt-1">
                          {isSteelSectionPage
                            ? "输入规格或 # 号，快速查询理论重量表结果。"
                            : "输入规格参数，实时输出米重/支重（理论值）"}
                        </div>
                      </div>
                      <span className="text-[10px] px-2 py-1 rounded-full bg-slate-50 border border-slate-100 text-gray-600 font-bold">
                        /weights/{slugText}
                      </span>
                    </div>

                    <WeightCalculatorClient
                      slug={slugText}
                      configJson={page.configJson as WeightConfig}
                    />
                  </div>
                </div>

                <div className="lg:col-span-2">
                  <div className="rounded-2xl border border-gray-100 bg-slate-50/40 p-5 lg:p-6">
                    <div className="text-sm font-extrabold text-gray-900">适用产品</div>
                    <div className="text-xs text-gray-500 mt-1">
                      来自 product_weight_mapping（用于卡片展示 & 内链）
                    </div>

                    {mappings?.length ? (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {mappings.slice(0, 24).map((m) => (
                          <span
                            key={m.productCode}
                            className="text-[11px] px-3 py-1 rounded-full bg-white border border-gray-200 text-gray-700 font-semibold"
                          >
                            {m.productCode}
                            <span className="text-gray-400 font-mono ml-2">
                              {m.displayUnit === "PIECE"
                                ? `支重${m.defaultLenM ? `(${m.defaultLenM}m)` : ""}`
                                : "米重"}
                            </span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-3 text-xs text-gray-500">
                        暂无映射（可在 product_weight_mapping 里补齐）
                      </div>
                    )}

                    <div className="mt-6 border-t border-gray-200 pt-4">
                      <div className="text-xs text-gray-500">
                        用途提示：对外展示为理论重量计算与查询，便于客户选型与沟通；实际交付以合同/协议为准。
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {!isSteelSectionPage ? (
                <div className="mt-8 rounded-2xl border border-gray-100 bg-slate-50/30 p-5 lg:p-6">
                  <div className="flex items-center justify-between gap-4 mb-4">
                    <div>
                      <div className="text-sm font-extrabold text-gray-900">公式说明</div>
                      <div className="text-xs text-gray-500 mt-1">
                        支持 Markdown（GFM 表格/列表/代码块）
                      </div>
                    </div>
                  </div>

                  <div className="prose prose-slate max-w-none text-gray-700 text-sm leading-7">
                    {contentMd ? (
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          h1: (p) => <h1 className="text-2xl font-extrabold mt-6 mb-3" {...p} />,
                          h2: (p) => <h2 className="text-xl font-extrabold mt-6 mb-3" {...p} />,
                          h3: (p) => <h3 className="text-lg font-extrabold mt-5 mb-2" {...p} />,
                          p: (p) => <p className="my-3 leading-7" {...p} />,
                          ul: (p) => <ul className="list-disc pl-5 my-3 space-y-1" {...p} />,
                          ol: (p) => <ol className="list-decimal pl-5 my-3 space-y-1" {...p} />,
                          li: (p) => <li className="leading-7" {...p} />,
                          a: (p) => (
                            <a
                              {...p}
                              className="text-blue-700 font-semibold hover:underline"
                              target="_blank"
                              rel="noreferrer"
                            />
                          ),
                          blockquote: (p) => (
                            <blockquote
                              {...p}
                              className="border-l-4 border-gray-200 pl-4 italic text-gray-600 my-4"
                            />
                          ),
                          code: (props: React.ComponentProps<"code">) => {
                            const className = String(props?.className || "");
                            const isBlock = /language-/.test(className);
                            if (!isBlock) {
                              return (
                                <code className="px-1 py-0.5 rounded bg-gray-100 border border-gray-200 text-gray-800">
                                  {props.children}
                                </code>
                              );
                            }
                            return (
                              <pre className="bg-gray-50/60 border border-gray-100 rounded-2xl p-4 overflow-x-auto">
                                <code className={className}>{props.children}</code>
                              </pre>
                            );
                          },
                          table: (p) => (
                            <div className="overflow-x-auto my-4">
                              <table className="w-full border-collapse text-sm" {...p} />
                            </div>
                          ),
                          thead: (p) => <thead className="bg-gray-50" {...p} />,
                          th: (p) => (
                            <th className="border border-gray-200 px-3 py-2 text-left" {...p} />
                          ),
                          td: (p) => (
                            <td className="border border-gray-200 px-3 py-2 align-top" {...p} />
                          ),
                          hr: (p) => <hr className="my-6 border-gray-200" {...p} />,
                        }}
                      >
                        {contentMd}
                      </ReactMarkdown>
                    ) : (
                      <div className="text-gray-500 text-sm">
                        暂无正文（你可以把 Markdown 写入 <code>weight_formula_page.contentMd</code>{" "}
                        字段）
                      </div>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        )}

        {isSteelSectionPage ? <WeightsHelpSection mode="profile" /> : null}

        {/* JSON-LD */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </div>
    </div>
  );
}
