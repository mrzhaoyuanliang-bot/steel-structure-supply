// src/components/budget/BudgetSummary.tsx

import type { BudgetSummaryData } from "@/lib/budget/types";

function fmtNumber(value: number, digits = 2) {
  return value.toLocaleString("zh-CN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export default function BudgetSummary({ summary }: { summary: BudgetSummaryData }) {
  const items = [
    { label: "总行数", value: `${summary.totalRows}`, tone: "text-gray-900" },
    { label: "总重量", value: `${fmtNumber(summary.totalWeightTon, 3)} 吨`, tone: "text-gray-900" },
    { label: "含税总价", value: `¥ ${fmtNumber(summary.totalAmount, 2)}`, tone: "text-gray-900" },
    {
      label: "不含税总价",
      value: `¥ ${fmtNumber(summary.totalAmountNoTax, 2)}`,
      tone: "text-emerald-700",
    },
  ];

  return (
    <div className="border-t border-gray-100 bg-white px-5 py-5 sm:px-6">
      <div className="mb-3 text-sm font-bold tracking-[0.16em] text-gray-400">汇总</div>
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-gradient-to-br from-white via-slate-50 to-white">
        <div className="grid divide-y divide-gray-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
          {items.map((item) => (
            <div key={item.label} className="px-5 py-4">
              <div className="text-sm font-medium text-gray-500">{item.label}</div>
              <div className={`mt-3 text-2xl font-bold tracking-tight ${item.tone}`}>
                {item.value}
              </div>
            </div>
          ))}
        </div>
        <div className="border-t border-dashed border-gray-200 px-5 py-3 text-xs leading-6 text-gray-500 sm:px-6">
          本页汇总按当前表格已录入行实时计算。含税总价按录入单价汇总，不含税总价按 13% 税率倒算。
        </div>
      </div>
    </div>
  );
}
