// src/app/admin/(auth)/products/_components/MobileProductCard.tsx
// 移动端产品卡片组件
"use client";

import Image from "next/image";
import { MoreHorizontal } from "lucide-react";
import { useState } from "react";
import { getProductImageUrl } from "@/utils/image-utils";
import type { AdminProduct } from "./ProductCard";

// 兜底图片常量
const FALLBACK_IMG = "/images/default-product.webp";

interface MobileProductCardProps {
  product: AdminProduct;
  onEdit: () => void;
  onDelete: (id: number, name: string) => void;
  onStats: () => void;
  onMatrix: () => void;
}

export default function MobileProductCard({
  product,
  onEdit,
  onDelete,
  onStats,
  onMatrix,
}: MobileProductCardProps) {
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  // 主图优先级：main_image -> thumb -> 默认图
  const thumb = getProductImageUrl(product);

  // 更新时间格式化
  const updatedLabel = product.updatedAt
    ? typeof product.updatedAt === "string"
      ? product.updatedAt.slice(0, 10)
      : new Date(product.updatedAt).toISOString().slice(0, 10)
    : "";

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3 shadow-sm">
      {/* 卡片内容 */}
      <div className="flex gap-3">
        {/* 左侧：缩略图 */}
        <div className="relative w-16 h-16 flex-shrink-0 overflow-hidden rounded-lg border bg-gray-50">
          <Image
            src={thumb}
            alt={product.name || ""}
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

        {/* 右侧：产品信息 */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between">
            <div className="min-w-0 flex-1">
              <h3 className="font-medium text-sm text-gray-900 truncate max-w-[150px] mb-1">
                {product.name || "未命名产品"}
              </h3>

              {/* 标签行 */}
              <div className="flex flex-wrap gap-2 mb-2">
                {product.material && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-blue-50 text-blue-700 shrink-0 max-w-[80px]">
                    材质: {product.material}
                  </span>
                )}
                {product.origin && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-green-50 text-green-700 shrink-0 max-w-[80px]">
                    产地: {product.origin}
                  </span>
                )}
              </div>

              {/* 规格信息 */}
              {product.spec && (
                <p className="text-xs text-gray-600 truncate mb-1 max-w-full whitespace-nowrap">
                  规格: {product.spec}
                </p>
              )}

              {/* 更新时间 */}
              {updatedLabel && (
                <p className="text-xs text-gray-400 whitespace-nowrap">更新: {updatedLabel}</p>
              )}
            </div>

            {/* 操作按钮区 */}
            <div className="flex items-center gap-2 ml-2">
              {/* 更多操作菜单 */}
              <div className="relative">
                <button
                  type="button"
                  aria-label="更多操作"
                  onClick={() => setShowMoreMenu(!showMoreMenu)}
                  className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
                >
                  <MoreHorizontal size={16} />
                </button>

                {showMoreMenu && (
                  <div className="absolute right-0 top-full mt-1 w-32 bg-white border border-gray-200 rounded-md shadow-lg z-10">
                    <div className="py-1">
                      <button
                        onClick={() => {
                          onEdit();
                          setShowMoreMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50 transition-colors"
                      >
                        编辑
                      </button>
                      <button
                        onClick={() => {
                          onStats();
                          setShowMoreMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50 transition-colors"
                      >
                        统计
                      </button>
                      <button
                        onClick={() => {
                          onMatrix();
                          setShowMoreMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50 transition-colors"
                      >
                        矩阵
                      </button>
                      <div className="border-t border-gray-100 my-1"></div>
                      <button
                        onClick={() => {
                          onDelete(product.id, product.name || "未命名产品");
                          setShowMoreMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 transition-colors"
                      >
                        删除
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 点击外部关闭菜单 */}
      {showMoreMenu && <div className="fixed inset-0 z-0" onClick={() => setShowMoreMenu(false)} />}
    </div>
  );
}
