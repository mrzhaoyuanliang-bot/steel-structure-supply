"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { motion } from "framer-motion";

interface Banner {
  image_url: string;
  title?: string;
  link_url?: string;
}

export default function BannerCarousel({
  banners,
  className = "",
}: {
  banners: Banner[];
  className?: string;
}) {
  const BLUR_DATA_URL = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
  const [current, setCurrent] = useState(0);

  // ✅ 自动轮播逻辑
  useEffect(() => {
    if (!banners || banners.length === 0) return;
    const timer = setInterval(() => {
      setCurrent((prev) => (prev + 1) % banners.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [banners]);

  if (!banners || banners.length === 0) return null;

  return (
    <div className={`relative w-full h-screen overflow-hidden ${className}`}>
      {banners.map((banner, index) => (
        <motion.div
          key={index}
          className="absolute inset-0"
          animate={{
            opacity: index === current ? 1 : 0,
            scale: index === current ? 1 : 1.05,
          }}
          transition={{ duration: 1.2, ease: "easeInOut" }}
        >
          <Image
            src={banner.image_url}
            alt={banner.title || `banner-${index}`}
            fill
            priority={index === 0}
            sizes="100vw"
            className="object-cover object-bottom"
            quality={70}
            placeholder="blur"
            blurDataURL={BLUR_DATA_URL}
          />
          <div className="absolute inset-0 bg-black/2 backdrop-blur-[0.5px]" />
        </motion.div>
      ))}

      {/* ✅ 圆点导航 */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-2 z-20">
        {banners.map((_, i) => (
          <button
            key={i}
            onClick={() => setCurrent(i)}
            className={`w-3 h-3 rounded-full transition-all ${
              i === current ? "bg-yellow-400 scale-125" : "bg-white/70 hover:bg-white"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
