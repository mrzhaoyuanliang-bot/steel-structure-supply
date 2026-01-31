// src/app/admin/(auth)/products/_components/RowProductList.tsx
"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { getProductImageUrl } from "@/utils/image-utils";

const FALLBACK_IMG = "/images/default-product.webp";

export type AdminProduct = {
  id: number;
  name: string;
  category: string;
  slug?: string | null;
  spec?: string | null;
  spec_json?: Record<string, unknown> | null;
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

type RowProductListProps = {
  products: AdminProduct[];
  onEdit: (product: AdminProduct) => void;
  onDelete: (id: number, name: string) => void;
  onOpenMatrix?: (product: AdminProduct) => void;
};

export default function RowProductList({
  products,
  onEdit,
  onDelete,
  onOpenMatrix,
}: RowProductListProps) {
  return (
    <div className="space-y-2">
      {products.map((product, index) => {
        const thumb = getProductImageUrl(product);


        const prevProduct = index > 0 ? products[index - 1] : null;
        const showProductName = prevProduct?.name !== product.name;
        const galleryCount = Array.isArray(product.gallery) ? product.gallery.length : 0;

        const updatedLabel = product.updatedAt
          ? typeof product.updatedAt === "string"
            ? product.updatedAt.slice(0, 10)
            : new Date(product.updatedAt).toISOString().slice(0, 10)
          : "";

        const latestQuote = product.quote?.[0];

        const subtitleParts: string[] = [];

        if (product.category) {
          subtitleParts.push(product.category);
        }

        if (product.spec) {
          subtitleParts.push(product.spec);
        } else {
          subtitleParts.push("规格未填");
        }

        if (product.material) {
          subtitleParts.push(product.material);
        }

        if (product.origin) {
          subtitleParts.push(product.origin);
        }

        const subtitle = subtitleParts.join(" · ");

        const statsPath = `/admin/products/stats/${product.id}`;

        return (
          <motion.div
            key={product.id}
            layout
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="
              flex items-stretch gap-3 rounded-lg border
              border-gray-200 bg-white p-3 hover:shadow-md
              hover:border-gray-300 transition-all
            "
          >
            <div className="flex-shrink-0">
              <div className="relative w-20 h-20 overflow-hidden rounded-lg border bg-gray-50">
                <img
                  src={thumb}
                  alt={product.name}
                  className="absolute inset-0 w-full h-full object-cover"
                  loading="lazy"
                  onError={(e) => {
                    const img = e.currentTarget as HTMLImageElement;
                    if (img?.src && img.src !== FALLBACK_IMG) {
                      img.src = FALLBACK_IMG;
                    }
                  }}
                />
              </div>
            </div>

            <div className="flex-1 min-w-0 flex flex-col justify-center">
              <div className="flex items-center gap-2 mb-1">
                <h3 className="text-sm font-semibold text-gray-900 truncate max-w-[140px]">
                  {product.name || "未命名产品"}
                </h3>

                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono bg-gray-100 text-gray-600 border border-gray-200 shrink-0">
                  #{product.id}
                </span>

                {updatedLabel && (
                  <span className="text-[10px] text-gray-400 truncate max-w-[100px] shrink-0">
                    更新：{updatedLabel}
                  </span>
                )}
              </div>

              <div className="text-xs text-gray-600 truncate mb-1 max-w-full">{subtitle}</div>

              <div className="flex items-center gap-2 text-[11px] text-gray-500">
                {latestQuote ? (
                  <>
                    <span className="font-medium text-amber-600">
                      最近报价：{latestQuote.price} 元/吨
                    </span>
                    {latestQuote.remark && (
                      <span className="rounded bg-amber-50 px-1.5 py-[1px] text-amber-700 border border-amber-100">
                        {latestQuote.remark}
                      </span>
                    )}
                  </>
                ) : product.price ? (
                  <span className="font-medium text-amber-600">
                    含税参考价：{product.price} 元/吨
                  </span>
                ) : null}

                {galleryCount > 0 && (
                  <span className="rounded bg-blue-50 px-1.5 py-[1px] text-blue-700 border border-blue-100">
                    附图 {galleryCount}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col items-end gap-1 justify-center">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => onEdit(product)}
                  className="px-3 py-1.5 text-xs rounded bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors whitespace-nowrap"
                >
                  编辑
                </button>

                <Link
                  href={statsPath}
                  className="px-3 py-1.5 text-xs rounded bg-amber-50 text-amber-600 hover:bg-amber-100 transition-colors whitespace-nowrap"
                >
                  统计
                </Link>
              </div>

              <div className="flex gap-1 mt-1">
                {onOpenMatrix && (
                  <button
                    type="button"
                    onClick={() => onOpenMatrix(product)}
                    className="px-3 py-1.5 text-xs rounded bg-purple-50 text-purple-600 hover:bg-purple-100 transition-colors whitespace-nowrap"
                  >
                    矩阵
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onDelete(product.id, product.name || "未命名产品")}
                  className="px-3 py-1.5 text-xs rounded bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors whitespace-nowrap"
                >
                  删除
                </button>
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
