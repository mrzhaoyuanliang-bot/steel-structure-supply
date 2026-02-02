// src/app/(site)/weights/page.tsx
import Link from "next/link";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Row = {
  id: number;
  slug: string;
  title: string | null;
  summary: string | null;
  updatedAt: Date | string | null;
  createdAt: Date | string | null;
};

function safeText(v: unknown) {
  return String(v ?? "").trim();
}

function fmtDateCN(v: unknown) {
  try {
    const d =
      v instanceof Date ? v : new Date(typeof v === "string" || typeof v === "number" ? v : "");
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("zh-CN");
  } catch {
    return "";
  }
}

export default async function WeightsIndexPage() {
  let rows: Row[] = [];
  try {
    const data = await prisma.$queryRaw<Row[]>`
      SELECT id, slug, title, summary, updatedAt, createdAt
      FROM weight_formula_page
      ORDER BY updatedAt DESC, id DESC
      LIMIT 200
    `;
    rows = data || [];
  } catch {
    rows = [];
  }

  return (
    <div className="bg-[#f7f8fa] min-h-screen">
      <div className="max-w-6xl mx-auto px-4 py-10">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="p-6 lg:p-8 border-b border-gray-100">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 text-emerald-700 text-xs font-bold bg-emerald-50 border border-emerald-100 px-3 py-1 rounded-full">
                  重量计算
                  <span className="text-gray-400 font-normal">/weights（列表页）</span>
                </div>
                <h1 className="mt-4 text-3xl lg:text-4xl font-extrabold tracking-tight text-gray-900">
                  钢材重量计算与理论表
                </h1>
                <p className="mt-3 text-sm text-gray-600">
                  选择一个计算器或理论表页面，进入后支持参数输入与（可选的）URL回填。
                </p>
              </div>

              <div className="flex gap-3">
                <Link
                  href="/weights/universal"
                  className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-sm shadow-md shadow-blue-100 transition"
                >
                  理论计算大全
                </Link>
                <Link
                  href="/prices"
                  className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-sm shadow-md shadow-amber-100 transition"
                >
                  去查价格
                </Link>
                <Link
                  href="/products"
                  className="inline-flex items-center justify-center px-4 py-2 rounded-xl border border-gray-200 bg-white hover:border-blue-200 hover:text-blue-700 text-gray-800 font-extrabold text-sm transition"
                >
                  产品中心
                </Link>
              </div>
            </div>
          </div>

          <div className="p-6 lg:p-8">
            {rows.length ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {rows.map((r) => {
                  const href = `/weights/${encodeURIComponent(r.slug)}`; // ✅ 关键：绝对不要再跳 /formulas
                  const title = safeText(r.title) || r.slug;
                  const summary = safeText(r.summary);
                  const updated = fmtDateCN(r.updatedAt || r.createdAt);

                  return (
                    <Link
                      key={r.id}
                      href={href}
                      className="group rounded-2xl border border-gray-100 bg-white p-6 hover:border-blue-200 hover:shadow-sm transition"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="text-base font-extrabold text-gray-900 group-hover:text-blue-700 transition">
                          {title}
                        </div>
                        <span className="text-[11px] font-mono px-3 py-1 rounded-full bg-slate-50 border border-slate-100 text-gray-600">
                          {r.slug}
                        </span>
                      </div>

                      {summary ? (
                        <div className="mt-3 text-sm text-gray-600 leading-7 line-clamp-3">
                          {summary}
                        </div>
                      ) : (
                        <div className="mt-3 text-sm text-gray-400">暂无简介</div>
                      )}

                      <div className="mt-4 text-xs text-gray-400">更新：{updated || "—"}</div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="text-sm text-gray-500">
                暂无数据。请先往{" "}
                <code className="px-1 py-0.5 bg-gray-50 border rounded">weight_formula_page</code>{" "}
                插入记录。
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
