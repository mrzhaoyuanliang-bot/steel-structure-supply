// src/components/ProductCard.tsx
"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import useProductClick from "@/hooks/useProductClick";
import { MapPin } from "lucide-react";
import { getProductImageUrl } from "@/utils/image-utils";
import { getProductEnglishName } from "@/lib/productCatalog";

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

  const imageSrc = getProductImageUrl(product);

  return (
    <motion.div
      whileHover={{ y: -4 }}
      className="group border border-gray-200 rounded-xl shadow-sm bg-white overflow-hidden cursor-pointer hover:shadow-md transition-all"
      onClick={handleClick}
    >
      <Link href={`/products/${product.slug || product.id}`}>
        {/* ✅ 图片区域：使用规范的图片URL，优先主图回退缩略图 */}
        <div className="relative w-full h-40 bg-gray-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageSrc}
            alt={getProductEnglishName(product.name)}
            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            loading="lazy"
          />

          {product.distance ? (
            <div className="absolute top-2 left-2 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-full flex items-center gap-1 backdrop-blur-sm z-10">
              <MapPin className="w-3 h-3" />
               <span>{product.distance}km away</span>
            </div>
          ) : null}
        </div>

        {/* 内容区域保持原产品中心口径：产品名 + 发布规格 + 报价入口 */}
        <div className="p-2.5">
          <h3 className="text-gray-900 font-bold text-sm truncate">{getProductEnglishName(product.name)}</h3>
          <p className="text-xs text-gray-500 mt-0.5 truncate">{product.spec || "Multi-spec available"}</p>

          <div className="mt-2 flex items-end justify-between gap-2">
            <span className="text-xs font-semibold text-blue-700 bg-blue-50 px-2 py-1 rounded">
              Price on Request
            </span>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
