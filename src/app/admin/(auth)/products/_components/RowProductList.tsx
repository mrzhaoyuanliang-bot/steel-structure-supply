// src/app/admin/(auth)/products/_components/RowProductList.tsx
"use client";

import { useState } from "react";
import type { MouseEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { BarChart3, Grid2X2, MoreHorizontal, Trash2 } from "lucide-react";
import { motion } from "framer-motion";
import { getProductImageUrl } from "@/utils/image-utils";
import type { AdminProduct } from "./ProductCard";

const FALLBACK_IMG = "/images/default-product.webp";

type RowProductListProps = {
  products: AdminProduct[];
  activeId?: number | null;
  onEdit: (product: AdminProduct) => void;
  onDelete: (id: number, name: string) => void;
  onOpenMatrix?: (product: AdminProduct) => void;
};

export default function RowProductList({
  products,
  activeId,
  onEdit,
  onDelete,
  onOpenMatrix,
}: RowProductListProps) {
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  const [menuPosition, setMenuPosition] = useState<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });

  const openMenu = (event: MouseEvent<HTMLButtonElement>, productId: number) => {
    if (openMenuId === productId) {
      setOpenMenuId(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const menuWidth = 128;
    const menuHeight = 116;
    const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth));
    const top =
      rect.bottom + menuHeight + 8 > window.innerHeight
        ? Math.max(8, rect.top - menuHeight - 6)
        : rect.bottom + 6;

    setMenuPosition({ left, top });
    setOpenMenuId(productId);
  };

  return (
    <div className="space-y-2">
      {products.map((product) => {
        const thumb = getProductImageUrl(product);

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
            className={[
              "flex items-center gap-3 rounded-lg border bg-white p-2.5 transition-all",
              activeId === product.id
                ? "border-blue-300 bg-blue-50/60 shadow-sm"
                : "border-gray-200 hover:border-gray-300 hover:bg-gray-50",
            ].join(" ")}
          >
            <div className="flex-shrink-0">
              <div className="relative w-16 h-16 overflow-hidden rounded-lg border bg-gray-50">
                <Image
                  src={thumb}
                  alt={product.name}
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
            </div>

            <div className="flex-1 min-w-0 flex flex-col justify-center">
              <div className="flex items-center gap-2 mb-1">
                <h3 className="text-sm font-semibold text-gray-900 truncate max-w-[220px]">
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
                      <span className="rounded bg-amber-50 px-1.5 py-[1px] text-amber-700 border border-amber-100 truncate max-w-[160px]">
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

            <div className="flex items-center gap-2 justify-center shrink-0">
              <button
                type="button"
                onClick={() => onEdit(product)}
                className="px-3 py-1.5 text-xs rounded-md bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap font-semibold"
              >
                编辑
              </button>

              <div className="relative">
                <button
                  type="button"
                  aria-label={`${product.name || "产品"} 更多操作`}
                  onClick={(event) => openMenu(event, product.id)}
                  className="flex h-8 w-8 items-center justify-center rounded-md bg-gray-50 text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>

                {openMenuId === product.id && (
                  <>
                    <button
                      type="button"
                      aria-label="关闭菜单"
                      className="fixed inset-0 z-40 cursor-default"
                      onClick={() => setOpenMenuId(null)}
                    />
                    <div
                      className="fixed z-50 w-32 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg"
                      style={{ left: menuPosition.left, top: menuPosition.top }}
                    >
                      <Link
                        href={statsPath}
                        onClick={() => setOpenMenuId(null)}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        <BarChart3 className="h-3.5 w-3.5 text-gray-500" />
                        统计
                      </Link>

                      {onOpenMatrix && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            onOpenMatrix(product);
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-purple-600 hover:bg-purple-50"
                        >
                          <Grid2X2 className="h-3.5 w-3.5" />
                          矩阵
                        </button>
                      )}

                      <div className="border-t border-gray-100" />
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          onDelete(product.id, product.name || "未命名产品");
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        删除
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
