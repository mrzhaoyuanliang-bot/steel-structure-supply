// src/app/admin/(auth)/products/_components/ProductCard.tsx
"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { getProductImageUrl } from "@/utils/image-utils";

// ⭐ 后台产品列表类型
// 兜底图片常量
const FALLBACK_IMG = "/images/default-product.webp";

export type AdminProduct = {
  id: number;
  name: string;
  category: string;
  productType?: string | null;
  slug?: string | null; // ⭐ 新增 slug
  spec?: string | null;
  spec_json?: unknown | null; // ⭐ 新增结构化规格
  material?: string | null;
  standard?: string | null;
  origin?: string | null;
  features?: string | null;
  description?: string | null;

  main_image?: string | null;
  main_image_thumb?: string | null;
  gallery?: string[] | null;

  price?: number | null;
  price_no_tax?: number | null;

  updatedAt?: string | Date | null;

  quote?: {
    price: number;
    remark?: string | null;
    createdAt?: string | Date;
  }[];
};

type ProductCardProps = {
  data: AdminProduct;
  onEdit: () => void;
  onDelete: () => void;
  onOpenMatrix?: () => void; // ⭐新增（可选 prop）
};

export default function ProductCard({
  data,
  onEdit,
  onDelete,
  onOpenMatrix, // ⭐新增
}: ProductCardProps) {
  // ⭐ 图片兜底：优先使用主图，回退到缩略图，最后使用默认图
  const thumb = getProductImageUrl(data);
  const galleryCount = Array.isArray(data.gallery) ? data.gallery.length : 0;

  // 统计页按 id，不变
  const statsPath = `/admin/products/stats/${data.id}`;

  // 更新时间展示
  const updatedLabel = data.updatedAt
    ? typeof data.updatedAt === "string"
      ? data.updatedAt.slice(0, 10)
      : new Date(data.updatedAt).toISOString().slice(0, 10)
    : "";

  const latestQuote = data.quote?.[0];

  return (
    <motion.div
      layout
      whileHover={{ scale: 1.01, translateY: -2 }}
      className="
        flex items-center justify-between rounded-xl border
        border-gray-100 bg-white px-3 py-3 shadow-sm 
        hover:shadow-md transition-all
      "
    >
      {/* 左侧：图片 + 信息 */}
      <div className="flex items-center gap-3 flex-1 min-w-0">
        {/* 主图 */}
        <div className="relative w-16 h-16 flex-shrink-0 overflow-hidden rounded-xl border bg-gray-50">
          <Image
            src={thumb}
            alt={data.name}
            fill
            sizes="64px"
            className="object-cover"
            onError={(e) => {
              const img = e.currentTarget as HTMLImageElement;
              if (img?.src && img.src !== FALLBACK_IMG) {
                img.src = FALLBACK_IMG;
              }
            }}
          />
        </div>

        {/* 文本区 */}
        <div className="flex-1 min-w-0 space-y-1">
          {/* 标题 + 更新时间 */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-gray-900">{data.name}</p>
              <p className="truncate text-xs text-gray-500">
                {data.category || "未分类"} · {data.spec || "规格未填"}
              </p>
            </div>

            {updatedLabel && (
              <span className="whitespace-nowrap text-[11px] text-gray-400">
                更新：{updatedLabel}
              </span>
            )}
          </div>

          {/* 参数 */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-500">
            <span>材质：{data.material || "—"}</span>
            <span>产地：{data.origin || "—"}</span>

            {galleryCount > 0 && (
              <span className="rounded bg-gray-50 px-2 py-[1px] text-[10px] text-gray-500">
                附图 {galleryCount}
              </span>
            )}
          </div>

          {/* 报价展示 */}
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {latestQuote ? (
              <>
                <span className="font-medium text-amber-600">
                  最近报价：{latestQuote.price} 元/吨
                </span>
                {latestQuote.remark && (
                  <span className="rounded bg-amber-50 px-2 py-[1px] text-amber-700">
                    {latestQuote.remark}
                  </span>
                )}
              </>
            ) : data.price ? (
              <span className="font-medium text-amber-600">含税参考价：{data.price} 元/吨</span>
            ) : (
              <span className="text-gray-400">暂无报价</span>
            )}
          </div>
        </div>
      </div>

      {/* 右侧操作按钮 */}
      <div className="ml-3 flex flex-col items-end gap-1 text-xs">
        <div className="mt-1 flex gap-1">
          <button
            type="button"
            onClick={onEdit}
            className="px-2 py-1 rounded bg-blue-50 text-blue-600 hover:bg-blue-100"
          >
            编辑
          </button>

          <Link
            href={statsPath}
            className="px-2 py-1 rounded bg-amber-50 text-amber-600 hover:bg-amber-100"
          >
            统计
          </Link>

          <button
            type="button"
            onClick={onDelete}
            className="px-2 py-1 rounded bg-rose-50 text-rose-600 hover:bg-rose-100"
          >
            删除
          </button>
          {onOpenMatrix && (
            <button
              onClick={onOpenMatrix}
              className="px-2 py-1 rounded bg-purple-50 text-purple-600 hover:bg-purple-100"
            >
              矩阵
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
