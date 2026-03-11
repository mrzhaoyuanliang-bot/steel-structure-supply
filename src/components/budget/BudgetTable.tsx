// src/components/budget/BudgetTable.tsx
"use client";

import BudgetRow from "@/components/budget/BudgetRow";
import type { BudgetLineCalculation, BudgetProductConfig, BudgetRowDraft } from "@/lib/budget/types";

type BudgetTableProps = {
  rows: BudgetRowDraft[];
  products: Record<string, BudgetProductConfig>;
  results: Record<string, BudgetLineCalculation>;
  onPatch: (id: string, patch: Partial<BudgetRowDraft>) => void;
  onValueChange: (id: string, key: keyof BudgetRowDraft["values"], value: string) => void;
  onDelete: (id: string) => void;
  onCopy: (id: string) => void;
  onAdd: () => void;
};

const headers = [
  "产品类型",
  "规格/型号",
  "厚度",
  "宽度",
  "边长A",
  "边长B",
  "外径",
  "长度",
  "展开宽",
  "材质",
  "国标号",
  "计价单位",
  "数量",
  "单价",
  "理论重量",
  "金额",
  "备注",
  "操作",
];

export default function BudgetTable(props: BudgetTableProps) {
  const { rows, products, results, onPatch, onValueChange, onDelete, onCopy, onAdd } = props;

  return (
    <section className="rounded-[28px] border border-gray-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-gray-100 px-5 py-5 sm:px-6">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">
            预算表格
          </div>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-gray-900">
            自动算重量、自动带价格、自动汇总金额
          </h2>
        </div>
        <button
          type="button"
          onClick={onAdd}
          className="rounded-2xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
        >
          新增一行
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-[1760px] table-fixed">
          <thead>
            <tr className="bg-slate-50">
              {headers.map((header) => (
                <th
                  key={header}
                  className="px-3 py-3 text-left text-xs font-bold uppercase tracking-wide text-gray-500"
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <BudgetRow
                key={row.id}
                row={row}
                product={products[row.productKey]}
                result={results[row.id]}
                canDelete={rows.length > 1}
                onPatch={onPatch}
                onValueChange={onValueChange}
                onDelete={onDelete}
                onCopy={onCopy}
                onAdd={onAdd}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
