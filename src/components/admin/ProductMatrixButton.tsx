// src/components/admin/ProductMatrixButton.tsx
"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";

interface ProductMatrixButtonProps {
  productType?: string | null;
}

export function ProductMatrixButton({ productType }: ProductMatrixButtonProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // 从产品字典里查这个品类，确认是否支持矩阵
  const catalogItem = PRODUCT_CATALOG.find((p) => p.code === productType);
  const enableMatrix = !!(catalogItem && catalogItem.enableMatrix);

  const handleClick = () => {
    if (!productType || !enableMatrix) return;
    const currentSearch = searchParams.toString();
    const from = `${pathname}${currentSearch ? `?${currentSearch}` : ""}`;
    router.push(
      `/admin/spec-preview?productType=${encodeURIComponent(productType)}&from=${encodeURIComponent(from)}`
    );
  };

  // 如果没匹配到品类，给一个灰色的不可用状态
  if (!productType || !enableMatrix) {
    return (
      <button
        type="button"
        className="px-3 py-1 rounded-full text-xs bg-gray-100 text-gray-400 cursor-not-allowed"
        disabled
      >
        无矩阵
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="px-3 py-1 rounded-full text-xs bg-purple-500 text-white hover:bg-purple-600 transition"
    >
      矩阵
    </button>
  );
}
