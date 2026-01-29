// src/components/product-detail/ProductHeroGallery.tsx
"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import Image from "next/image";
import ThumbnailItem from "@/components/product-detail/ThumbnailItem";
import { getProductImageUrl } from "@/utils/image-utils";

export default function ProductHeroGallery({
  productName,
  materialDisplay,
  gallery,
  activeIndex,
  onChangeIndex,
  activeImageFallback = "/images/default-product.webp",
  mainImageThumb,
}: {
  productName: string;
  materialDisplay: string;
  gallery: string[];
  activeIndex: number;
  onChangeIndex: (idx: number) => void;
  activeImageFallback?: string;
  mainImageThumb?: string | null;
}) {
  const buildThumbUrl = (url: string) => {
    if (!url) return url;
    const clean = url.split("?")[0].split("#")[0];
    if (!clean) return url;
    const lastSlash = clean.lastIndexOf("/");
    if (lastSlash === -1) return url;
    const dir = clean.slice(0, lastSlash + 1);
    const name = clean.slice(lastSlash + 1);
    if (!name || name.startsWith("thumb_")) return url;
    const dot = name.lastIndexOf(".");
    const base = dot > 0 ? name.slice(0, dot) : name;
    if (!base) return url;
    return `${dir}thumb_${base}.webp`;
  };

  const isUploadsUrl = (url: string) => {
    const s = String(url || "").trim();
    if (!s) return false;
    if (s.startsWith("/uploads/")) return true;
    try {
      const u = new URL(s);
      return u.pathname.startsWith("/uploads/");
    } catch {
      return false;
    }
  };

  const showThumbnails = gallery.length > 1;

  const activeImage = gallery[activeIndex] || gallery[0] || activeImageFallback;
  const validExtraImages = gallery.slice(1);
  const showDesktopStrip = validExtraImages.length > 0 && gallery.length > 1;

  // 双层图片状态管理
  const [thumbLoaded, setThumbLoaded] = useState(false);
  const [mainLoaded, setMainLoaded] = useState(false);

  // 获取缩略图和主图的URL
  const productForImage = { main_image_thumb: mainImageThumb, main_image: activeImage };
  const thumbUrl = getProductImageUrl(productForImage);
  const mainUrl = activeImage;

  // 重置加载状态当切换图片时
  useEffect(() => {
    setThumbLoaded(false);
    setMainLoaded(false);
  }, [activeImage]);

  return (
    <div className="lg:col-span-7 flex flex-col">
      <div className="relative w-full aspect-[4/3] bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm group">
        {/* 缩略图层：初始显示 */}
        <motion.div
          key={`thumb-${activeImage}`}
          initial={{ opacity: 1 }}
          animate={{ opacity: mainLoaded ? 0 : 1 }}
          transition={{ duration: 0.3 }}
          className="absolute inset-0"
        >
          <Image
            src={thumbUrl}
            alt={`${productName} 缩略图`}
            fill
            priority={false}
            sizes="(max-width: 768px) 100vw, 66vw"
            className="object-contain p-2"
            unoptimized={isUploadsUrl(thumbUrl)}
            onLoad={() => setThumbLoaded(true)}
          />
        </motion.div>

        {/* 主图层：加载完成后淡入覆盖缩略图 */}
        <motion.div
          key={`main-${activeImage}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: mainLoaded ? 1 : 0 }}
          transition={{ duration: 0.3 }}
          className="absolute inset-0"
        >
          <Image
            src={mainUrl}
            alt={productName}
            fill
            priority={activeIndex === 0}
            sizes="(max-width: 768px) 100vw, 66vw"
            className="object-contain p-2 transition-transform duration-700 group-hover:scale-[1.02]"
            unoptimized={isUploadsUrl(mainUrl)}
            onLoad={() => setMainLoaded(true)}
          />
        </motion.div>

        <div className="absolute top-4 left-4 bg-blue-600/90 text-white backdrop-blur px-3 py-1.5 rounded-lg text-xs font-bold shadow-lg z-10 tracking-wide flex items-center gap-2">
          <span>{materialDisplay}</span>
        </div>

        {showDesktopStrip && (
          <div className="hidden lg:flex absolute bottom-3 right-3 gap-2 z-20 p-2 bg-white/90 backdrop-blur-md rounded-xl border border-white/50 shadow-sm max-w-[62%] overflow-x-auto custom-scrollbar">
            {gallery.slice(0, 5).map((img, i) => (
              <ThumbnailItem
                key={`${img}-${i}`}
                img={img}
                thumb={buildThumbUrl(img)}
                active={activeIndex === i}
                onClick={(e: any) => {
                  e.stopPropagation();
                  onChangeIndex(i);
                }}
              />
            ))}
          </div>
        )}
      </div>

      {showThumbnails && (
        <div className="flex lg:hidden gap-2 mt-3 overflow-x-auto pb-2 px-1 custom-scrollbar">
          {gallery.map((img, i) => (
            <ThumbnailItem
              key={`${img}-${i}`}
              img={img}
              thumb={buildThumbUrl(img)}
              active={activeIndex === i}
              onClick={() => onChangeIndex(i)}
              isMobile
            />
          ))}
        </div>
      )}
    </div>
  );
}
