// src/components/product-detail/ProductDetailHeader.tsx
"use client";

import { FileText } from "lucide-react";

export default function ProductDetailHeader() {
  return (
    <div className="px-6 py-4 border-b border-gray-100 bg-white/95 backdrop-blur sticky top-0 z-10 flex items-center gap-3">
      <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
        <FileText size={20} />
      </div>
      <div>
        <h3 className="text-base font-bold text-gray-900">Product Details & Specifications</h3>
      </div>
    </div>
  );
}
