// src/components/product-detail/ThumbnailItem.tsx
"use client";

import type { MouseEvent } from "react";
import { useEffect, useState } from "react";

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
  onClick: (e?: MouseEvent<HTMLButtonElement>) => void;
  isMobile?: boolean;
}) {
  const [src, setSrc] = useState<string>(thumb || img);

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
      aria-label="Switch image"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt="thumbnail"
        className="absolute inset-0 w-full h-full object-cover"
        loading="lazy"
        onError={() => {
          if (src !== img) setSrc(img);
        }}
      />
    </button>
  );
}
