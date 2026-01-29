// src/components/product-detail/ThumbnailItem.tsx
"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

export default function ThumbnailItem({
  img,
  thumb,
  active,
  onClick,
  isMobile = false,
}: {
  img: string;
  thumb?: string | null;
  active: boolean;
  onClick: (e?: unknown) => void;
  isMobile?: boolean;
}) {
  const [src, setSrc] = useState<string>(thumb || img);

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

  useEffect(() => {
    setSrc(thumb || img);
  }, [thumb, img]);

  return (
    <button
      onClick={onClick}
      className={`relative rounded-lg overflow-hidden border-2 transition-all shrink-0 
        ${isMobile ? "w-16 h-16" : "w-12 h-12"}
        ${
          active
            ? "border-blue-500 ring-2 ring-blue-500/20 scale-105 z-10"
            : "border-transparent hover:border-gray-200 opacity-80 hover:opacity-100"
        }`}
      aria-label="切换图片"
    >
      <Image
        src={src}
        alt="thumbnail"
        fill
        className="object-cover"
        loading="lazy"
        sizes="48px"
        unoptimized={isUploadsUrl(src)}
        onError={() => {
          if (src !== img) setSrc(img);
        }}
      />
    </button>
  );
}
