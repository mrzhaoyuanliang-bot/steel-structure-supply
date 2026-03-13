// src/components/budget/BudgetPageClient.tsx
"use client";

import { useCallback, useMemo, useState } from "react";
import BudgetHelp from "@/components/budget/BudgetHelp";
import BudgetSummary from "@/components/budget/BudgetSummary";
import BudgetTable from "@/components/budget/BudgetTable";
import FormulaReference from "@/components/budget/FormulaReference";
import { calculateBudgetLine, summarizeBudgetLines } from "@/lib/budget/calculate";
import { BUDGET_PRODUCT_RULE_MAP, BUDGET_PRODUCT_RULES } from "@/lib/budget/productRules";
import type { BudgetRowDraft } from "@/lib/budget/types";

let budgetRowFallbackSeq = 0;

function createBudgetRowId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `budget-${crypto.randomUUID()}`;
  }

  budgetRowFallbackSeq += 1;
  return `budget-${Date.now()}-${budgetRowFallbackSeq}`;
}

function createBudgetRow(id: string, partial?: Partial<BudgetRowDraft>): BudgetRowDraft {
  return {
    id,
    productKey: "",
    model: "",
    material: "",
    standardNo: "",
    pricingUnit: "吨",
    quantity: "",
    unitPrice: "",
    unitPriceMode: "auto",
    unitPriceHint: "先选择产品并补全规格",
    tonPriceReference: null,
    remark: "",
    values: {},
    sectionWeightKgPerM: null,
    ...partial,
  };
}

function isSameValue(left: unknown, right: unknown) {
  if (left === right) return true;
  if (
    left &&
    right &&
    typeof left === "object" &&
    typeof right === "object" &&
    JSON.stringify(left) === JSON.stringify(right)
  ) {
    return true;
  }
  return false;
}

export default function BudgetPageClient() {
  const [rows, setRows] = useState<BudgetRowDraft[]>([createBudgetRow(createBudgetRowId())]);

  const handlePatch = useCallback((id: string, patch: Partial<BudgetRowDraft>) => {
    setRows((current) =>
      current.map((row) => {
        if (row.id !== id) return row;

        const next = { ...row, ...patch };
        if (patch.productKey && patch.productKey !== row.productKey) {
          const product = BUDGET_PRODUCT_RULE_MAP[patch.productKey];
          return {
            ...next,
            model: "",
            material: product?.materialOptions[0] || "",
            standardNo: product?.standardNo || "",
            pricingUnit: product?.defaultUnit || "吨",
            quantity: "",
            unitPrice: "",
            unitPriceMode: "auto",
            unitPriceHint: product?.canPriceMatch ? "补全规格后自动匹配报价" : "该品类暂未接入自动报价",
            tonPriceReference: null,
            values: { ...(product?.defaultValues || {}) },
            sectionWeightKgPerM: null,
          };
        }
        const changed = (Object.keys(patch) as Array<keyof BudgetRowDraft>).some((key) => {
          return !isSameValue(row[key], next[key]);
        });
        if (!changed) return row;
        return next;
      })
    );
  }, []);

  const handleValueChange = useCallback(
    (id: string, key: keyof BudgetRowDraft["values"], value: string) => {
      setRows((current) =>
        current.map((row) => {
          if (row.id !== id) return row;
          if (row.values[key] === value) return row;
          return { ...row, values: { ...row.values, [key]: value } };
        })
      );
    },
    []
  );

  const handleAdd = useCallback(() => {
    setRows((current) => [...current, createBudgetRow(createBudgetRowId())]);
  }, []);

  const handleDelete = useCallback((id: string) => {
    setRows((current) => (current.length <= 1 ? current : current.filter((row) => row.id !== id)));
  }, []);

  const handleCopy = useCallback((id: string) => {
    setRows((current) => {
      const target = current.find((row) => row.id === id);
      if (!target) return current;
      const copy = createBudgetRow(createBudgetRowId(), {
        ...target,
        unitPriceMode: target.unitPrice ? "manual" : "auto",
        unitPriceHint: target.unitPrice ? "复制自上一行，可继续调整" : "复制后可继续自动匹配报价",
      });
      return [...current, copy];
    });
  }, []);

  const results = useMemo(() => {
    return Object.fromEntries(
      rows.map((row) => [row.id, calculateBudgetLine(row, BUDGET_PRODUCT_RULE_MAP[row.productKey])])
    );
  }, [rows]);

  const summary = useMemo(() => summarizeBudgetLines(Object.values(results)), [results]);

  return (
    <div className="space-y-6">
      <section className="rounded-[32px] border border-emerald-100 bg-gradient-to-br from-white via-emerald-50 to-amber-50 px-5 py-7 shadow-sm sm:px-8 sm:py-9">
        <div className="max-w-6xl">
          <div className="inline-flex items-center rounded-full border border-emerald-200 bg-white/80 px-3 py-1 text-xs font-bold tracking-[0.2em] text-emerald-700">
            BUDGET TOOL
          </div>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-gray-900 sm:text-[42px] lg:text-[44px]">
            采购成本预算
          </h1>
          <p className="mt-4 max-w-[100rem] text-[13px] leading-8 text-gray-600 sm:text-[14px] lg:whitespace-nowrap">
            面向下游贸易商、加工企业、工程采购人员。这里不是单纯看公式，而是把规格、理论重量、销售价快照和总金额放进同一张预算表里，做成能反复使用的工具页。
          </p>
        </div>
      </section>

      <BudgetTable
        rows={rows}
        products={BUDGET_PRODUCT_RULE_MAP}
        results={results}
        onPatch={handlePatch}
        onValueChange={handleValueChange}
        onDelete={handleDelete}
        onCopy={handleCopy}
        onAdd={handleAdd}
      />

      <BudgetSummary summary={summary} />
      <FormulaReference />
      <BudgetHelp />

      <section className="rounded-[28px] border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          {BUDGET_PRODUCT_RULES.map((item) => (
            <span
              key={item.key}
              className="rounded-full border border-gray-200 bg-slate-50 px-3 py-1 text-xs font-medium text-gray-600"
            >
              {item.name}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
