// src/components/home/ProjectShowcase.tsx
"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

type CarouselProduct = {
  id: number;
  name: string;
  slug?: string | null;
  productType?: string | null;
  main_image?: string | null;
  href: string;
  summary?: string | null;
};

type ProjectItem = {
  id: number;
  name: string;
  slug: string | null | undefined;
  summary?: string | null; // 你如果有简介字段就用
  content?: string | null; // 或者详情内容截取
  mainImage?: string | null; // 主图
  href: string;
};

// ✅ 热门项目：固定的 4 个项目 code
const PROJECT_CODES = [
  "project_greenhouse_processing",
  "project_strip_slitting_leveling",
  "project_strip_pickling",
  "project_pv_carport",
] as const;

function buildHref(p: ProjectItem) {
  // 优先使用产品的href，否则跳转产品页
  return p.href || `/products/${p.slug ? p.slug : `p-${p.id}`}`;
}

function pickExcerpt(p: ProjectItem) {
  const raw = (p.summary || p.content || "").trim();
  if (!raw) return "支持定制加工服务";
  return raw.length > 120 ? raw.slice(0, 120) + "…" : raw;
}

export default function ProjectShowcase({
  carouselProducts,
}: {
  carouselProducts?: CarouselProduct[];
}) {
  // ✅ 热门项目：从发布的产品中匹配code，数据完全来自 carouselProducts
  const featuredProjects = PROJECT_CODES.map((code) => {
    const product = carouselProducts?.find((p: CarouselProduct) => {
      const productType = (p.productType || "").trim().toLowerCase();
      const slug = (p.slug || "").trim().toLowerCase();
      const targetCode = code.trim().toLowerCase();

      return productType === targetCode || slug === targetCode;
    });

    if (!product) return null;

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      summary: product.summary,
      content: null,
      mainImage: product.main_image,
      href: product.href,
    };
  }).filter((project): project is NonNullable<typeof project> => project !== null);

  if (!featuredProjects?.length) return null;

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-10">
      <div className="mb-6">
        <h2 className="text-xl font-semibold tracking-tight">热门项目 · 加工与定制</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          一单一议，按需求给方案、给交期、给报价（点击进入详情页了解更多）。
        </p>
      </div>

      <div className="space-y-10">
        {featuredProjects.slice(0, 4).map((p, idx) => {
          const reverse = idx % 2 === 1;
          const href = buildHref(p);

          return (
            <div
              key={p.id}
              className={`grid items-center gap-6 rounded-2xl border bg-white p-5 shadow-sm md:grid-cols-2 ${
                reverse ? "md:[&>div:first-child]:order-2" : ""
              }`}
            >
              {/* 图 */}
              <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-muted">
                {p.mainImage ? (
                  <Image
                    src={p.mainImage}
                    alt={p.name}
                    fill
                    className="object-cover"
                    sizes="(max-width: 768px) 100vw, 50vw"
                    priority={idx === 0}
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                    暂无主图
                  </div>
                )}
              </div>

              {/* 文 */}
              <div>
                <div className="text-3xl font-semibold text-red-600/90">
                  {String(idx + 1).padStart(2, "0")}
                </div>
                <h3 className="mt-2 text-xl font-semibold">{p.name}</h3>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">{pickExcerpt(p)}</p>

                <div className="mt-5 flex gap-3">
                  <Link
                    href={href}
                    className="inline-flex items-center rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
                  >
                    了解更多
                  </Link>
                  <Link
                    href="/contact"
                    className="inline-flex items-center rounded-lg border px-4 py-2 text-sm font-medium hover:bg-muted"
                  >
                    获取方案/报价
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
