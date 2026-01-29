"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  showHeader?: boolean;
  showCloseButton?: boolean;
}

export default function BottomSheet({
  open,
  onClose,
  title,
  children,
  showHeader = true,
  showCloseButton = true,
}: BottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleEscape);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999]">
      {/* 遮罩层 */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300"
        onClick={onClose}
      />

      {/* 底部抽屉 */}
      <div className="absolute bottom-0 left-0 right-0 bg-white rounded-t-3xl shadow-2xl transition-transform duration-300 ease-out animate-in slide-in-from-bottom">
        {/* 拖拽指示条 */}
        <div className="flex justify-center pt-2 pb-1">
          <div className="w-12 h-1.5 bg-gray-300 rounded-full" />
        </div>

        {/* 头部 */}
        {showHeader && (
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="text-gray-500 font-medium text-sm active:scale-95 transition"
            >
              取消
            </button>

            {title && <h2 className="font-semibold text-gray-900 text-base">{title}</h2>}

            {showCloseButton && (
              <button
                type="button"
                onClick={onClose}
                className="text-blue-600 font-medium text-sm active:scale-95 transition"
              >
                完成
              </button>
            )}
          </div>
        )}

        {/* 内容区域 */}
        <div className="max-h-[70vh] overflow-y-auto">{children}</div>
      </div>
    </div>,
    document.body
  );
}
