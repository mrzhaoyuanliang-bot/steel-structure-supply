// src/components/budget/BudgetSummary.tsx

import type { BudgetSummaryData } from "@/lib/budget/types";

function fmtNumber(value: number, digits = 2) {
  return value.toLocaleString("zh-CN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export default function BudgetSummary({ summary }: { summary: BudgetSummaryData }) {
  const cards = [
    { label: "总行数", value: `${summary.totalRows}` },
    { label: "总重量", value: `${fmtNumber(summary.totalWeightTon, 3)} 吨` },
    { label: "总金额", value: `¥ ${fmtNumber(summary.totalAmount, 2)}` },
    {
      label: "平均吨价",
      value: summary.averageTonPrice ? `¥ ${fmtNumber(summary.averageTonPrice, 2)}/吨` : "待计算",
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className="rounded-2xl border border-gray-200 bg-white px-4 py-4 shadow-sm"
        >
          <div className="text-xs font-medium text-gray-500">{card.label}</div>
          <div className="mt-2 text-xl font-extrabold tracking-tight text-gray-900">
            {card.value}
          </div>
        </div>
      ))}
    </div>
  );
}
