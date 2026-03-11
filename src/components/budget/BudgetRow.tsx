// src/components/budget/BudgetRow.tsx
"use client";

import { useEffect, useMemo } from "react";
import { Copy, Plus, Trash2, RefreshCw } from "lucide-react";
import { buildBudgetSpecText, convertTonPriceToUnitPrice } from "@/lib/budget/calculate";
import { buildBudgetPriceLookupParams, lookupBudgetPrice, lookupSectionWeight } from "@/lib/budget/priceLookup";
import { BUDGET_PRODUCT_RULES } from "@/lib/budget/productRules";
import type { BudgetLineCalculation, BudgetProductConfig, BudgetRowDraft } from "@/lib/budget/types";

type BudgetRowProps = {
  row: BudgetRowDraft;
  product?: BudgetProductConfig;
  result: BudgetLineCalculation;
  canDelete: boolean;
  onPatch: (id: string, patch: Partial<BudgetRowDraft>) => void;
  onValueChange: (id: string, key: keyof BudgetRowDraft["values"], value: string) => void;
  onDelete: (id: string) => void;
  onCopy: (id: string) => void;
  onAdd: () => void;
};

function fmt(value: number | null, suffix = "") {
  if (!value || !Number.isFinite(value)) return "—";
  return `${value.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  })}${suffix}`;
}

function isInputVisible(product: BudgetProductConfig | undefined, key: keyof BudgetRowDraft["values"]) {
  return !!product?.inputs.some((input) => input.key === key);
}

export default function BudgetRow(props: BudgetRowProps) {
  const { row, product, result, canDelete, onPatch, onValueChange, onDelete, onCopy, onAdd } = props;
  const sectionModel = row.model.trim();
  const priceLookupParams = useMemo(
    () =>
      buildBudgetPriceLookupParams({
        product,
        model: row.model,
        material: row.material,
        values: {
          diameter: row.values.diameter,
          sideA: row.values.sideA,
          sideB: row.values.sideB,
          stripWidth: row.values.stripWidth,
          thickness: row.values.thickness,
          width: row.values.width,
        },
      }),
    [
      product,
      row.material,
      row.model,
      row.values.diameter,
      row.values.sideA,
      row.values.sideB,
      row.values.stripWidth,
      row.values.thickness,
      row.values.width,
    ]
  );

  useEffect(() => {
    if (!product || product.formulaKind !== "section_lookup" || !product.sectionKind) {
      if (row.sectionWeightKgPerM !== null) onPatch(row.id, { sectionWeightKgPerM: null });
      return;
    }

    if (!sectionModel) {
      if (row.sectionWeightKgPerM !== null) onPatch(row.id, { sectionWeightKgPerM: null });
      return;
    }

    let canceled = false;
    const timer = window.setTimeout(async () => {
      const lookup = await lookupSectionWeight(product.sectionKind!, sectionModel);
      if (canceled) return;
      onPatch(row.id, {
        sectionWeightKgPerM: lookup.ok ? lookup.kgPerM : null,
      });
    }, 250);

    return () => {
      canceled = true;
      window.clearTimeout(timer);
    };
  }, [onPatch, product, row.id, row.sectionWeightKgPerM, sectionModel]);

  useEffect(() => {
    if (!product || product.formulaKind !== "cz_purlin" || !product.modelStripWidthMap) return;
    if (!row.model) return;

    const matchedStripWidth = product.modelStripWidthMap[row.model];
    if (!matchedStripWidth || row.values.stripWidth === matchedStripWidth) return;

    onValueChange(row.id, "stripWidth", matchedStripWidth);
  }, [onValueChange, product, row.id, row.model, row.values.stripWidth]);

  useEffect(() => {
    if (!product || row.unitPriceMode === "manual") return;

    if (!priceLookupParams) {
      const nextHint = product.canPriceMatch ? "补全规格后自动匹配报价" : "该品类暂未接入自动报价";
      if (row.unitPriceHint !== nextHint || row.unitPrice) {
        onPatch(row.id, { unitPrice: "", tonPriceReference: null, unitPriceHint: nextHint });
      }
      return;
    }

    let canceled = false;
    const timer = window.setTimeout(async () => {
      const lookup = await lookupBudgetPrice(priceLookupParams);
      if (canceled) return;

      if (!lookup.ok) {
        onPatch(row.id, {
          unitPrice: "",
          tonPriceReference: null,
          unitPriceHint: lookup.hint,
        });
        return;
      }

      const converted = convertTonPriceToUnitPrice(lookup.pricePerTon, row.pricingUnit, {
        kgPerM: result.kgPerM,
        kgPerPiece: result.kgPerPiece,
      });
      onPatch(row.id, {
        unitPrice: converted ? String(converted) : "",
        tonPriceReference: lookup.pricePerTon,
        unitPriceHint:
          lookup.source === "api"
            ? `${lookup.hint}${lookup.updatedAt ? ` · ${String(lookup.updatedAt).slice(0, 10)}` : ""}`
            : lookup.hint,
      });
    }, 300);

    return () => {
      canceled = true;
      window.clearTimeout(timer);
    };
  }, [
    onPatch,
    priceLookupParams,
    product,
    result.kgPerM,
    result.kgPerPiece,
    row.id,
    row.pricingUnit,
    row.unitPrice,
    row.unitPriceHint,
    row.unitPriceMode,
  ]);

  const specPreview = buildBudgetSpecText(row, product);
  const productInputs = product?.inputs ?? [];
  const unitOptions = product?.supportedUnits ?? ["吨", "米", "支"];

  return (
    <tr className="border-b border-gray-100 align-top last:border-b-0">
      <td className="px-3 py-3">
        <select
          value={row.productKey}
          onChange={(e) => onPatch(row.id, { productKey: e.target.value })}
          className="w-40 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
        >
          <option value="">选择产品</option>
          {PRODUCT_OPTIONS.map((item) => (
            <option key={item.key} value={item.key}>
              {item.name}
            </option>
          ))}
        </select>
      </td>

      <td className="px-3 py-3">
        {product?.modelOptions?.length ? (
          <select
            value={row.model}
            onChange={(e) => onPatch(row.id, { model: e.target.value })}
            className="w-44 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
          >
            <option value="">选择型号</option>
            {product.modelOptions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        ) : (
          <input
            value={row.model}
            onChange={(e) => onPatch(row.id, { model: e.target.value })}
            placeholder={specPreview || "可手填型号"}
            className="w-44 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
          />
        )}
        <div className="mt-1 text-[11px] text-gray-400">{specPreview || "尺寸会自动拼成规格"}</div>
      </td>

      {ALL_INPUT_KEYS.map((key) => {
        const input = productInputs.find((item) => item.key === key);
        const visible = isInputVisible(product, key);

        return (
          <td key={key} className="px-3 py-3">
            {visible && input ? (
              input.options?.length ? (
                <select
                  value={row.values[key] || ""}
                  onChange={(e) => onValueChange(row.id, key, e.target.value)}
                  className="w-24 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
                >
                  <option value="">{input.label}</option>
                  {input.options.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={row.values[key] || ""}
                  onChange={(e) => onValueChange(row.id, key, e.target.value)}
                  placeholder={input.placeholder}
                  className="w-24 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
                />
              )
            ) : (
              <div className="w-24 rounded-xl border border-dashed border-gray-200 px-3 py-2 text-center text-xs text-gray-300">
                —
              </div>
            )}
          </td>
        );
      })}

      <td className="px-3 py-3">
        <input
          value={row.material}
          onChange={(e) => onPatch(row.id, { material: e.target.value })}
          list={`material-${row.id}`}
          placeholder="材质"
          className="w-28 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
        />
        <datalist id={`material-${row.id}`}>
          {(product?.materialOptions || []).map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
      </td>

      <td className="px-3 py-3">
        <input
          value={row.standardNo}
          onChange={(e) => onPatch(row.id, { standardNo: e.target.value })}
          placeholder="国标号"
          className="w-36 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
        />
      </td>

      <td className="px-3 py-3">
        <select
          value={row.pricingUnit}
          onChange={(e) =>
            onPatch(row.id, { pricingUnit: e.target.value as BudgetRowDraft["pricingUnit"] })
          }
          className="w-20 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
        >
          {unitOptions.map((unit) => (
            <option key={unit} value={unit}>
              {unit}
            </option>
          ))}
        </select>
      </td>

      <td className="px-3 py-3">
        <input
          value={row.quantity}
          onChange={(e) => onPatch(row.id, { quantity: e.target.value })}
          placeholder="数量"
          className="w-24 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
        />
      </td>

      <td className="px-3 py-3">
        <input
          value={row.unitPrice}
          onChange={(e) =>
            onPatch(row.id, {
              unitPrice: e.target.value,
              unitPriceMode: "manual",
              unitPriceHint: "已手动覆盖单价",
            })
          }
          placeholder="单价"
          className="w-28 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
        />
        <div className="mt-1 flex items-center gap-2 text-[11px] text-gray-400">
          <span>{row.unitPriceHint || "—"}</span>
          <button
            type="button"
            onClick={() => onPatch(row.id, { unitPriceMode: "auto" })}
            className="inline-flex items-center gap-1 rounded-full border border-gray-200 px-2 py-0.5 text-[11px] font-medium text-gray-500 hover:border-emerald-200 hover:text-emerald-700"
          >
            <RefreshCw className="h-3 w-3" />
            自动
          </button>
        </div>
      </td>

      <td className="px-3 py-3">
        <div className="w-32 rounded-2xl bg-slate-50 px-3 py-2 text-sm">
          <div className="font-semibold text-gray-900">
            {row.pricingUnit === "支" ? fmt(result.kgPerPiece, " kg/支") : fmt(result.kgPerM, " kg/m")}
          </div>
          <div className="mt-1 text-[11px] text-gray-400">
            总重 {fmt(result.totalWeightTon, " 吨")}
          </div>
        </div>
      </td>

      <td className="px-3 py-3">
        <div className="min-w-28 rounded-2xl bg-emerald-50 px-3 py-2 text-sm">
          <div className="font-extrabold text-emerald-700">¥ {fmt(result.amount)}</div>
          <div className="mt-1 text-[11px] text-emerald-700/80">
            吨价均值 {result.averageTonPrice ? `¥ ${fmt(result.averageTonPrice)}/吨` : "待计算"}
          </div>
        </div>
      </td>

      <td className="px-3 py-3">
        <input
          value={row.remark}
          onChange={(e) => onPatch(row.id, { remark: e.target.value })}
          placeholder="仓库、税票、交期等"
          className="w-40 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
        />
      </td>

      <td className="px-3 py-3">
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onCopy(row.id)}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:border-emerald-200 hover:text-emerald-700"
          >
            <Copy className="h-3.5 w-3.5" />
            复制
          </button>
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:border-emerald-200 hover:text-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" />
            新增
          </button>
          <button
            type="button"
            disabled={!canDelete}
            onClick={() => onDelete(row.id)}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            删除
          </button>
        </div>
      </td>
    </tr>
  );
}

const ALL_INPUT_KEYS: Array<keyof BudgetRowDraft["values"]> = [
  "thickness",
  "width",
  "sideA",
  "sideB",
  "diameter",
  "length",
  "stripWidth",
];

const PRODUCT_OPTIONS = [
  ...BUDGET_PRODUCT_RULES.map((item) => ({ key: item.key, name: item.name })),
];
