// src/components/budget/BudgetTable.tsx
"use client";

import BudgetRow from "@/components/budget/BudgetRow";
import BudgetSummary from "@/components/budget/BudgetSummary";
import type {
  BudgetInputKey,
  BudgetLineCalculation,
  BudgetProductConfig,
  BudgetRowDraft,
  BudgetSummaryData,
} from "@/lib/budget/types";

type BudgetTableProps = {
  rows: BudgetRowDraft[];
  products: Record<string, BudgetProductConfig>;
  results: Record<string, BudgetLineCalculation>;
  summary: BudgetSummaryData;
  onPatch: (id: string, patch: Partial<BudgetRowDraft>) => void;
  onValueChange: (id: string, key: keyof BudgetRowDraft["values"], value: string) => void;
  onDelete: (id: string) => void;
  onCopy: (id: string) => void;
  onAdd: () => void;
};

const INPUT_KEY_ORDER: BudgetInputKey[] = [
  "thickness",
  "width",
  "sideA",
  "sideB",
  "diameter",
  "length",
  "stripWidth",
];

function isVisibleInputForProduct(product: BudgetProductConfig | undefined, key: BudgetInputKey) {
  if (!product) return false;
  if (
    key === "length" &&
    (product.formulaKind === "strip" || product.formulaKind === "cz_purlin")
  ) {
    return false;
  }
  return product.inputs.some((input) => input.key === key);
}

export default function BudgetTable(props: BudgetTableProps) {
  const { rows, products, results, summary, onPatch, onValueChange, onDelete, onCopy, onAdd } =
    props;
  const visibleInputKeys = INPUT_KEY_ORDER.filter((key) =>
    rows.some((row) => isVisibleInputForProduct(products[row.productKey], key))
  );
  const minTableWidth = 440 + visibleInputKeys.length * 120;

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

      <div className="overflow-x-auto overflow-y-visible">
        <table className="table-fixed" style={{ minWidth: `${minTableWidth}px` }}>
          <tbody>
            {rows.map((row) => (
              <BudgetRow
                key={row.id}
                row={row}
                product={products[row.productKey]}
                result={results[row.id]}
                visibleInputKeys={visibleInputKeys}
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

      <BudgetSummary summary={summary} />
    </section>
  );
}
