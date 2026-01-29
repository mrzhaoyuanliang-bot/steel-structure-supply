"use client";

import PipeMatrixCard from "@/components/admin/PipeMatrixCard";
import PipeWeightMatrixCard from "@/components/admin/PipeWeightMatrixCard";

export default function PipeMatrixPage() {
  return (
    <div className="p-6 space-y-6">
      <h2 className="text-lg font-semibold">管类价格矩阵（方管 / 镀锌方管 / 焊管 等）</h2>
      <PipeMatrixCard />

      <h2 className="text-lg font-semibold mt-10">管类支重矩阵（kg/m）</h2>
      <p className="text-xs text-gray-500 -mt-2">
        * 支重只需录入一次，AI 自动用于计算报价，不常改动。
      </p>
      <PipeWeightMatrixCard />
    </div>
  );
}
