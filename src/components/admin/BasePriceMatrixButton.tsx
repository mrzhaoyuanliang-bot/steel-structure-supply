"use client";

import { useRouter } from "next/navigation";

interface BasePriceMatrixButtonProps {
  basePriceId: number | string;
}

export function BasePriceMatrixButton({ basePriceId }: BasePriceMatrixButtonProps) {
  const router = useRouter();

  const handleClick = () => {
    if (!basePriceId) return;
    router.push(`/admin/spec-preview/${basePriceId}`);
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
