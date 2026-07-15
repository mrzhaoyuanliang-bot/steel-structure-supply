"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import Modal from "@/components/product-detail/Modal";

export default function WechatQrModal({
  isOpen,
  onClose,
  urls,
}: {
  isOpen: boolean;
  onClose: () => void;
  urls: string[];
}) {
  const items = useMemo(() => urls.filter(Boolean), [urls]);
  const [index, setIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  useEffect(() => {
    if (isOpen) setIndex(0);
  }, [isOpen]);

  if (items.length === 0) return null;

  const isMulti = items.length > 1;
  const activeUrl = items[index] || items[0];

  const goPrev = () => setIndex((prev) => (prev - 1 + items.length) % items.length);
  const goNext = () => setIndex((prev) => (prev + 1) % items.length);

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-w-sm">
      <div
        className="relative"
        onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          if (touchStartX == null) return;
          const deltaX = (e.changedTouches[0]?.clientX ?? 0) - touchStartX;
          if (Math.abs(deltaX) > 40) {
            if (deltaX > 0) goPrev();
            else goNext();
          }
          setTouchStartX(null);
        }}
      >
        {isMulti ? (
          <button
            type="button"
            onClick={goPrev}
            className="absolute left-0 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/90 p-2 text-gray-700 shadow hover:bg-white"
            aria-label="Previous QR code"
          >
            <ChevronLeft size={18} />
          </button>
        ) : null}

        <div className="p-2 border border-gray-100 rounded-xl inline-block bg-white shadow-sm">
          <Image
            src={activeUrl}
            alt={`WeChat QR ${index + 1}`}
            width={220}
            height={220}
            className="rounded-lg"
          />
        </div>

        {isMulti ? (
          <button
            type="button"
            onClick={goNext}
            className="absolute right-0 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/90 p-2 text-gray-700 shadow hover:bg-white"
            aria-label="Next QR code"
          >
            <ChevronRight size={18} />
          </button>
        ) : null}
      </div>

      <p className="text-gray-800 font-bold mt-4 text-lg">Scan to Add Sales Manager</p>
      {isMulti ? (
        <>
          <p className="mt-1 text-xs text-gray-500">Swipe left/right to switch</p>
          <div className="mt-3 flex items-center justify-center gap-2">
            {items.map((_, dotIndex) => (
              <button
                key={dotIndex}
                type="button"
                onClick={() => setIndex(dotIndex)}
                className={[
                  "h-2.5 rounded-full transition-all",
                  dotIndex === index ? "w-6 bg-green-600" : "w-2.5 bg-gray-300",
                ].join(" ")}
                aria-label={`View QR ${dotIndex + 1}`}
              />
            ))}
          </div>
        </>
      ) : null}
    </Modal>
  );
}
