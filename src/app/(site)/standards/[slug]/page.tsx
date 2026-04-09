// src/app/(site)/standards/[slug]/page.tsx
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { formatDateInShanghai } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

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

function buildCanonical(slug: string) {
  const CANONICAL = "https://gangxintong.com";
  return `${CANONICAL}/standards/${encodeURIComponent(slug)}`;
}

/* ============================================================
🚀 generateMetadata
============================================================ */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;

  const std = await prisma.productStandard.findFirst({
    where: { slug },
    select: {
      code: true,
      slug: true,
      title: true,
      summary: true,
      updatedAt: true,
      category: true,
    },
  });

  if (!std) return { title: "执行标准未找到" };

  const codeShow = formatStdCode(std.code);
  const title = safeText(std.title) || "执行标准";
  const summary = safeText(std.summary);

  const canonical = buildCanonical(slug);

  const desc =
    summary ||
    `查看 ${codeShow}（${title}）的执行标准说明、适用范围、技术要求与要点解读。用于钢材报价与选型参考。`;

  return {
    title: `${codeShow} ${title} - 执行标准说明 | 钢信通`,
    description: clampText(desc, 150),
    alternates: { canonical },
    openGraph: {
      title: `${codeShow} ${title}`,
      description: clampText(desc, 180),
      url: canonical,
      siteName: "钢信通",
      images: [{ url: "/images/banner_home_2.webp" }],
      type: "article",
    },
  };
}

/* ============================================================
🏷️ Standard Page
============================================================ */
export default async function StandardDetailPage({ params }: Props) {
  const { slug } = await params;

  const std = await prisma.productStandard.findFirst({
    where: { slug },
    include: {
      products: {
        select: {
          id: true,
          name: true,
          slug: true,
          spec: true,
          material: true,
          main_image: true,
          origin: true,
          productType: true,
          updatedAt: true,
        },
        orderBy: { updatedAt: "desc" },
        take: 12,
      },
    },
  });

  if (!std) notFound();

  const codeShow = formatStdCode(std.code);
  const title = safeText(std.title) || "执行标准";
  const summary = safeText(std.summary);
  const category = safeText(std.category) || "标准";
  const updatedAt = std.updatedAt ? formatDateInShanghai(std.updatedAt) : "";

  const canonical = buildCanonical(slug);

  // ✅ JSON-LD（简单稳：WebPage）
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `${codeShow} ${title}`,
    description:
      summary || `查看 ${codeShow}（${title}）的执行标准说明、适用范围、技术要求与要点解读。`,
    url: canonical,
    dateModified: std.updatedAt ? new Date(std.updatedAt).toISOString() : undefined,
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
          name: "执行标准",
          item: "https://gangxintong.com/standards",
        },
        { "@type": "ListItem", position: 3, name: codeShow, item: canonical },
      ],
    },
  } as Record<string, unknown>;

  const products = Array.isArray(std.products) ? std.products : [];
  const hasProducts = products.length > 0;

  return (
    <div className="bg-[#f8f9fa] min-h-screen">
      <div className="max-w-5xl mx-auto px-4 py-8 lg:py-10">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {/* top */}
          <div className="p-6 lg:p-8 border-b border-gray-100">
            <div className="flex flex-wrap gap-2 items-center mb-4">
              <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-100">
                执行标准
              </span>
              {category ? (
                <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-gray-50 text-gray-700 border border-gray-100">
                  {category}
                </span>
              ) : null}
              {updatedAt ? (
                <span className="text-[11px] text-gray-400 font-mono">更新日期：{updatedAt}</span>
              ) : null}
            </div>

            <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight text-gray-900">
              {codeShow}
            </h1>
            <p className="mt-2 text-gray-700 font-semibold">{title}</p>

            {summary ? (
              <p className="mt-4 text-sm text-gray-600 leading-7">{summary}</p>
            ) : (
              <p className="mt-4 text-sm text-gray-600 leading-7">
                本页为 {codeShow} 的执行标准说明与要点解读，可用于钢材选型、报价与验收参考。
              </p>
            )}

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

          {/* content */}
          <div className="p-6 lg:p-8">
            <div className="rounded-2xl border border-gray-100 bg-slate-50/30 p-5 lg:p-6">
              <div className="flex items-center justify-between gap-4 mb-4">
                <div>
                  <div className="text-xs text-gray-500 font-medium">标准正文</div>
                  <div className="text-[11px] text-gray-400 mt-1">
                    支持 Markdown：标题/列表/表格/代码块/引用等（GFM）
                  </div>
                </div>
                <div className="text-[11px] text-gray-400 font-mono">slug: {std.slug}</div>
              </div>

              {/* ✅ Markdown 真渲染（不解析 HTML，安全） */}
              <div className="prose prose-slate max-w-none text-gray-700 text-sm leading-7">
                {std.content ? (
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

                      // ✅ 关键修复：不使用 inline 字段，靠 className 判断是否代码块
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
                    {std.content}
                  </ReactMarkdown>
                ) : (
                  <div className="text-gray-500 text-sm">
                    暂无正文内容（你可以把 Markdown 内容写入 <code>product_standard.content</code>{" "}
                    字段）。
                  </div>
                )}
              </div>
            </div>

            {/* related products */}
            <div className="mt-8">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-lg font-extrabold text-gray-900">关联产品</h2>
                  <p className="text-xs text-gray-500 mt-1">
                    来自 ProductStandard.products 反查（强内链，有利 SEO）
                  </p>
                </div>

                {hasProducts ? (
                  <Link
                    href={`/products?standard=${encodeURIComponent(std.code)}`}
                    className="text-xs font-bold text-blue-700 hover:text-blue-900"
                  >
                    查看更多 →
                  </Link>
                ) : null}
              </div>

              {hasProducts ? (
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {products.slice(0, 12).map((p) => {
                    const href = `/products/${p.slug || p.id}`;
                    const img = safeText(p.main_image);
                    const spec = safeText(p.spec);
                    const mat = safeText(p.material);
                    const origin = safeText(p.origin);

                    return (
                      <Link
                        key={p.id}
                        href={href}
                        className="group bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition overflow-hidden"
                      >
                        <div className="p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="font-extrabold text-gray-900 group-hover:text-blue-800 transition truncate">
                                {p.name}
                              </div>
                              <div className="mt-1 text-xs text-gray-500 space-y-1">
                                <div className="truncate">
                                  规格：
                                  <span className="text-gray-700 font-semibold">{spec || "—"}</span>
                                </div>
                                <div className="truncate">
                                  材质：
                                  <span className="text-gray-700 font-semibold">{mat || "—"}</span>
                                </div>
                                <div className="truncate">
                                  仓库/产地：
                                  <span className="text-gray-700 font-semibold">
                                    {origin || "—"}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="shrink-0">
                              <span className="text-[10px] px-2 py-1 rounded-full bg-slate-50 border border-slate-100 text-gray-600 font-bold">
                                去详情
                              </span>
                            </div>
                          </div>

                          {img ? (
                            <div className="mt-3 rounded-xl border border-gray-100 bg-slate-50/40 overflow-hidden">
                              {/* ✅ 不用 next/image：避免你项目里图片来源差异导致构建报错 */}
                              <div
                                className="h-28 bg-center bg-cover"
                                style={{ backgroundImage: `url(${img})` }}
                              />
                            </div>
                          ) : (
                            <div className="mt-3 h-28 rounded-xl border border-gray-100 bg-slate-50/40 flex items-center justify-center text-xs text-gray-400">
                              暂无图片
                            </div>
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-4 text-sm text-gray-500 bg-white rounded-2xl border border-gray-100 p-5">
                  该标准暂未关联到任何产品（请检查产品表的 <code>standardCode</code>{" "}
                  是否正确填写并指向 <code>product_standard.code</code>）。
                </div>
              )}
            </div>
          </div>
        </div>

        {/* JSON-LD */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </div>
    </div>
  );
}
