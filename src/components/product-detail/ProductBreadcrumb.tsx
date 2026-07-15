// src/components/product-detail/ProductBreadcrumb.tsx
"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";

export default function ProductBreadcrumb({ productName }: { productName: string }) {
  return (
    <nav className="flex items-center text-sm text-gray-500 mb-6 overflow-hidden whitespace-nowrap">
      <Link href="/" className="hover:text-blue-600 transition-colors">
        Home
      </Link>
      <ChevronRight size={14} className="mx-1 text-gray-400" />
      <Link href="/products" className="hover:text-blue-600 transition-colors">
        Products
      </Link>
      <ChevronRight size={14} className="mx-1 text-gray-400" />
      <span className="text-gray-900 font-medium truncate">{productName}</span>
    </nav>
  );
}
