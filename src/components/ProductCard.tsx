// src/components/ProductCard.tsx
"use client";

import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import useProductClick from "@/hooks/useProductClick";
import { MapPin } from "lucide-react";
import { getProductImageUrl } from "@/utils/image-utils";

interface ProductCardProps {
  product: {
    id: number | string;
    slug?: string;
    name: string;
    main_image?: string;
    main_image_thumb?: string;
    spec?: string;
    price?: number | null;
    warehouseName?: string;
    distance?: number;
  };
}

export default function ProductCard({ product }: ProductCardProps) {
  const { trackProductClick } = useProductClick();

  const handleClick = () => {
    // 防止 null.id 错误：确保 product 和 product.id 存在
    if (!product || !product.id) {
      return;
    }

    trackProductClick({
      productId: Number(product.id),
      productName: product.name || "",
      spec: product.spec || "",
      galleryIndex: 0,
      sourcePage: "product-list",
    });
  };

  const hasPrice =
    product.price !== null && product.price !== undefined && Number(product.price) > 0;

  return (
    <motion.div
      whileHover={{ y: -4 }}
      className="group border border-gray-200 rounded-xl shadow-sm bg-white overflow-hidden cursor-pointer hover:shadow-md transition-all"
      onClick={handleClick}
    >
      <Link href={`/products/${product.slug || product.id}`}>
        {/* ✅ 图片区域：使用规范的图片URL，优先缩略图回退主图 */}
        <div className="relative w-full h-40 bg-gray-100">
          <Image
            src={getProductImageUrl(product)}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 20vw"
            className="object-cover group-hover:scale-105 transition-transform duration-500"
            priority={false}
          />

          {product.distance ? (
            <div className="absolute top-2 left-2 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-full flex items-center gap-1 backdrop-blur-sm z-10">
              <MapPin className="w-3 h-3" />
              <span>距您 {product.distance}km</span>
            </div>
          ) : null}
        </div>

        {/* 内容区域（稍微压缩高度，让列表更紧凑） */}
        <div className="p-2.5">
          <h3 className="text-gray-900 font-bold text-sm truncate">{product.name}</h3>
          <p className="text-xs text-gray-500 mt-0.5 truncate">{product.spec || "多规格可选"}</p>

          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              {hasPrice ? (
                <div className="flex items-baseline gap-1">
                  <span className="text-xs text-red-600 font-medium">¥</span>
                  <span className="text-lg font-bold text-red-600">{product.price}</span>
                </div>
              ) : (
                <span className="text-xs text-blue-600 bg-blue-50 px-2 py-1 rounded">
                  查看实时报价
                </span>
              )}
            </div>

            {product.warehouseName ? (
              <div className="text-[10px] text-gray-400 bg-gray-50 px-1.5 py-0.5 rounded truncate max-w-[110px]">
                {product.warehouseName}
              </div>
            ) : null}
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
