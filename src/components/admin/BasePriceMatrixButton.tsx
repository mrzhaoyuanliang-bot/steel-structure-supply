"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

interface BasePriceMatrixButtonProps {
  basePriceId: number | string;
}

export function BasePriceMatrixButton({ basePriceId }: BasePriceMatrixButtonProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const handleClick = () => {
    if (!basePriceId) return;
    const currentSearch = searchParams.toString();
    const from = `${pathname}${currentSearch ? `?${currentSearch}` : ""}`;
    router.push(`/admin/spec-preview/${basePriceId}?from=${encodeURIComponent(from)}`);
  };

  return (
    <button
      onClick={handleClick}
      className="px-3 py-1 rounded-full text-xs bg-purple-500 text-white hover:bg-purple-600 transition"
    >
      矩阵
    </button>
  );
}
