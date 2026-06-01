// src/components/budget/BudgetRow.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { Copy, Plus, Trash2, RefreshCw } from "lucide-react";
import { buildBudgetSpecText, convertTonPriceToUnitPrice } from "@/lib/budget/calculate";
import {
  buildBudgetPriceLookupParams,
  lookupBudgetPrice,
  lookupSectionWeight,
} from "@/lib/budget/priceLookup";
import { BUDGET_PRODUCT_RULES } from "@/lib/budget/productRules";
import { getProductSelectGroups, PRODUCT_CATALOG } from "@/lib/productCatalog";
import type {
  BudgetInputKey,
  BudgetLineCalculation,
  BudgetProductConfig,
  BudgetPublishedOptionPayload,
  BudgetRowDraft,
} from "@/lib/budget/types";

type BudgetRowProps = {
  row: BudgetRowDraft;
  product?: BudgetProductConfig;
  result: BudgetLineCalculation;
  visibleInputKeys: BudgetInputKey[];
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

function isInputVisible(
  product: BudgetProductConfig | undefined,
  key: keyof BudgetRowDraft["values"]
) {
  if (!product) return false;
  if (
    key === "length" &&
    (product.formulaKind === "strip" || product.formulaKind === "cz_purlin")
  ) {
    return false;
  }
  return !!product.inputs.some((input) => input.key === key);
}

const EMPTY_PUBLISHED_OPTIONS: BudgetPublishedOptionPayload = {
  specOptions: [],
  thicknessOptions: [],
  thicknessBySpec: {},
  materialOptions: [],
  specMetaBySpec: {},
};

const MODEL_MUTEX_KEYS: Array<keyof BudgetRowDraft["values"]> = [
  "width",
  "sideA",
  "sideB",
  "diameter",
  "stripWidth",
];

function normalizeOptionValue(value: string) {
  return value.trim().replace(/[×xX]/g, "*").replace(/\s+/g, "");
}

function extractSpecNumbers(value: string) {
  return (normalizeOptionValue(value).match(/\d+(?:\.\d+)?/g) || []).map(Number);
}

function compareNumericSpecs(left: string, right: string) {
  const a = extractSpecNumbers(left);
  const b = extractSpecNumbers(right);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const av = a[i];
    const bv = b[i];
    if (av == null && bv == null) break;
    if (av == null) return -1;
    if (bv == null) return 1;
    if (av !== bv) return av - bv;
  }
  return normalizeOptionValue(left).localeCompare(normalizeOptionValue(right), "zh-Hans-CN");
}

function compareSquareRectSpecs(left: string, right: string) {
  const a = extractSpecNumbers(left);
  const b = extractSpecNumbers(right);
  const a1 = a[0] ?? 0;
  const a2 = a[1] ?? a1;
  const b1 = b[0] ?? 0;
  const b2 = b[1] ?? b1;
  const aIsSquare = a1 === a2;
  const bIsSquare = b1 === b2;

  if (aIsSquare !== bIsSquare) return aIsSquare ? -1 : 1;
  if (a1 !== b1) return a1 - b1;
  if (a2 !== b2) return a2 - b2;
  return compareNumericSpecs(left, right);
}

function sortBudgetSpecs(productKey: string, options: string[]) {
  const list = Array.from(new Set(options.filter(Boolean)));
  const isSquareRect = [
    "square_rect_pipe",
    "galvanized_square_rect_pipe",
    "strip_galvanized_square_rect_pipe",
    "zam_square_rect_pipe",
  ].includes(productKey);

  return list.sort((left, right) =>
    isSquareRect ? compareSquareRectSpecs(left, right) : compareNumericSpecs(left, right)
  );
}

function buildSpecDrivenValues(
  row: BudgetRowDraft,
  product: BudgetProductConfig | undefined,
  publishedOptions: BudgetPublishedOptionPayload
) {
  const normalizedModel = normalizeOptionValue(row.model);
  const meta = normalizedModel ? publishedOptions.specMetaBySpec[normalizedModel] : null;
  if (!meta) return null;

  const nextValues = { ...row.values };

  for (const key of MODEL_MUTEX_KEYS) {
    if (key in nextValues) nextValues[key] = "";
  }

  if (meta.width) nextValues.width = meta.width;
  if (meta.sideA) nextValues.sideA = meta.sideA;
  if (meta.sideB) nextValues.sideB = meta.sideB;
  if (meta.diameter) nextValues.diameter = meta.diameter;
  if (meta.stripWidth) nextValues.stripWidth = meta.stripWidth;

  if (product?.formulaKind !== "cz_purlin" && !meta.stripWidth) {
    nextValues.stripWidth = "";
  }

  const allowedThicknesses = publishedOptions.thicknessBySpec[normalizedModel] || [];
  const currentThickness = row.values.thickness || "";
  if (allowedThicknesses.length === 1 && currentThickness !== allowedThicknesses[0]) {
    nextValues.thickness = allowedThicknesses[0];
  } else if (
    allowedThicknesses.length > 1 &&
    currentThickness &&
    !allowedThicknesses.includes(currentThickness)
  ) {
    nextValues.thickness = "";
  }

  return {
    model: meta.spec,
    values: nextValues,
  } satisfies Partial<BudgetRowDraft>;
}

function getSpecDrivenInputKeys(model: string, publishedOptions: BudgetPublishedOptionPayload) {
  const normalizedModel = normalizeOptionValue(model);
  const meta = normalizedModel ? publishedOptions.specMetaBySpec[normalizedModel] : null;
  if (!meta) return new Set<BudgetInputKey>();

  const keys = new Set<BudgetInputKey>();
  for (const key of MODEL_MUTEX_KEYS) {
    if (meta[key]) keys.add(key);
  }
  return keys;
}

export default function BudgetRow(props: BudgetRowProps) {
  const {
    row,
    product,
    result,
    visibleInputKeys,
    canDelete,
    onPatch,
    onValueChange,
    onDelete,
    onCopy,
    onAdd,
  } = props;
  const [publishedOptions, setPublishedOptions] =
    useState<BudgetPublishedOptionPayload>(EMPTY_PUBLISHED_OPTIONS);
  const sectionModel = row.model.trim();
  const normalizedModel = normalizeOptionValue(row.model);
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
  const productInputs = product?.inputs ?? [];
  const specDrivenInputKeys = useMemo(
    () => getSpecDrivenInputKeys(row.model, publishedOptions),
    [publishedOptions, row.model]
  );
  const unitOptions = product?.supportedUnits ?? ["吨", "米", "支"];
  const materialOptions = useMemo(
    () =>
      Array.from(
        new Set([...(product?.materialOptions || []), ...publishedOptions.materialOptions])
      ),
    [product?.materialOptions, publishedOptions.materialOptions]
  );
  const modelOptions = useMemo(() => {
    const published = publishedOptions.specOptions;
    if (published.length) return sortBudgetSpecs(row.productKey, published);
    return sortBudgetSpecs(row.productKey, product?.modelOptions || []);
  }, [product?.modelOptions, publishedOptions.specOptions, row.productKey]);

  useEffect(() => {
    if (!row.productKey) {
      setPublishedOptions(EMPTY_PUBLISHED_OPTIONS);
      return;
    }

    let canceled = false;
    fetch(`/api/public/budget-product-options?productType=${encodeURIComponent(row.productKey)}`)
      .then((res) => res.json())
      .then((data) => {
        if (canceled) return;
        setPublishedOptions(data?.ok && data?.data ? data.data : EMPTY_PUBLISHED_OPTIONS);
      })
      .catch(() => {
        if (canceled) return;
        setPublishedOptions(EMPTY_PUBLISHED_OPTIONS);
      });

    return () => {
      canceled = true;
    };
  }, [row.productKey]);

  useEffect(() => {
    const nextPatch = buildSpecDrivenValues(row, product, publishedOptions);
    if (!nextPatch) return;

    const modelChanged = nextPatch.model !== row.model;
    const valuesChanged =
      JSON.stringify(nextPatch.values || {}) !== JSON.stringify(row.values || {});
    if (!modelChanged && !valuesChanged) return;

    onPatch(row.id, nextPatch);
  }, [onPatch, product, publishedOptions, row, row.id]);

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
  const specPreviewText =
    !normalizedModel && specPreview && normalizeOptionValue(specPreview) !== normalizedModel
      ? specPreview
      : "";
  const thicknessInput = productInputs.find((item) => item.key === "thickness");
  const selectedThickness = (row.values.thickness || "").trim();
  const modelOptionsFiltered = useMemo(() => {
    if (!selectedThickness) return modelOptions;

    const next = modelOptions.filter((item) => {
      const normalized = normalizeOptionValue(item);
      const allowed = publishedOptions.thicknessBySpec[normalized] || [];
      return allowed.length === 0 || allowed.includes(selectedThickness);
    });

    return next.length ? next : modelOptions;
  }, [modelOptions, publishedOptions.thicknessBySpec, selectedThickness]);
  const thicknessOptions = useMemo(() => {
    if (!thicknessInput?.options?.length && !publishedOptions.thicknessOptions.length) return [];

    const linked =
      normalizedModel && publishedOptions.thicknessBySpec[normalizedModel]?.length
        ? publishedOptions.thicknessBySpec[normalizedModel]
        : publishedOptions.thicknessOptions;

    const merged = linked.length ? linked : thicknessInput?.options || [];
    return Array.from(new Set(merged));
  }, [
    normalizedModel,
    publishedOptions.thicknessBySpec,
    publishedOptions.thicknessOptions,
    thicknessInput?.options,
  ]);

  const handleModelChange = (value: string) => {
    const normalized = normalizeOptionValue(value);
    const canonicalValue = publishedOptions.specMetaBySpec[normalized]?.spec || value;
    onPatch(row.id, { model: canonicalValue });
  };

  const handleDimensionChange = (key: keyof BudgetRowDraft["values"], value: string) => {
    if (MODEL_MUTEX_KEYS.includes(key) && value.trim() && row.model) {
      onPatch(row.id, {
        model: "",
        values: {
          ...row.values,
          [key]: value,
        },
      });
      return;
    }

    onValueChange(row.id, key, value);
  };

  return (
    <tr className="border-b border-gray-100 align-top last:border-b-0">
      <td className="px-3 py-3">
        <select
          value={row.productKey}
          onChange={(e) => onPatch(row.id, { productKey: e.target.value })}
          className="w-40 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
        >
          <option value="">选择产品</option>
          {PRODUCT_OPTION_GROUPS.map((group) => [
            <option key={`group-${group.group}`} value="" disabled>
              {`──── ${group.group} ────`}
            </option>,
            ...group.list.map((item) => (
              <option key={item.code} value={item.code}>
                {item.label}
              </option>
            )),
          ])}
        </select>
      </td>

      <td className="px-3 py-3">
        {modelOptionsFiltered.length ? (
          <select
            value={row.model}
            onChange={(e) => handleModelChange(e.target.value)}
            className="w-44 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
          >
            <option value="">选择规格</option>
            {modelOptionsFiltered.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        ) : (
          <input
            value={row.model}
            onChange={(e) => handleModelChange(e.target.value)}
            placeholder={specPreview || "可手填型号"}
            className="w-44 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
          />
        )}
        {!normalizedModel ? (
          <div className="mt-1 text-[11px] text-gray-400">
            {specPreviewText || "尺寸会自动拼成规格"}
          </div>
        ) : null}
      </td>

      {visibleInputKeys.map((key) => {
        const input = productInputs.find((item) => item.key === key);
        const visible = isInputVisible(product, key) && !specDrivenInputKeys.has(key);
        const options = key === "thickness" ? thicknessOptions : input?.options || [];

        return (
          <td key={key} className="px-3 py-3">
            {visible && input ? (
              options.length ? (
                <select
                  value={row.values[key] || ""}
                  onChange={(e) => handleDimensionChange(key, e.target.value)}
                  className="w-24 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
                >
                  <option value="">{input.label}</option>
                  {options.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={row.values[key] || ""}
                  onChange={(e) => handleDimensionChange(key, e.target.value)}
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
          {materialOptions.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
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
        <div className="flex w-36 items-center gap-2">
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
            className="min-w-0 flex-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-300"
          />
          <button
            type="button"
            title={row.unitPriceHint || "自动匹配价格"}
            onClick={() => onPatch(row.id, { unitPriceMode: "auto" })}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-500 hover:border-emerald-200 hover:text-emerald-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </td>

      <td className="px-3 py-3">
        <div className="min-w-32 rounded-2xl bg-emerald-50 px-3 py-2 text-sm">
          <div className="whitespace-nowrap font-extrabold text-emerald-700">
            ¥ {fmt(result.amount)}
          </div>
        </div>
      </td>

      <td className="px-3 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onCopy(row.id)}
            className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white px-2 text-xs font-semibold text-gray-700 hover:border-emerald-200 hover:text-emerald-700"
          >
            <Copy className="h-3.5 w-3.5" />
            复制
          </button>
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white px-2 text-xs font-semibold text-gray-700 hover:border-emerald-200 hover:text-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" />
            新增
          </button>
          <button
            type="button"
            disabled={!canDelete}
            onClick={() => onDelete(row.id)}
            className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-red-100 bg-red-50 px-2 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            删除
          </button>
        </div>
      </td>
    </tr>
  );
}

const BUDGET_PRODUCT_KEYS = new Set(BUDGET_PRODUCT_RULES.map((item) => item.key));

const PRODUCT_OPTION_GROUPS = getProductSelectGroups(
  PRODUCT_CATALOG.filter(
    (item) => !item.isProject && item.category !== "项目" && BUDGET_PRODUCT_KEYS.has(item.code)
  )
);
