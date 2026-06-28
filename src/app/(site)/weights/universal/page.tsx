// src/app/(site)/weights/universal/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import {
  BASE_PRICE_PRODUCTS,
  PRODUCT_CATALOG,
  getCatalogItem,
  resolveProductCode,
  type ProductCatalogItem,
} from "@/lib/productCatalog";
import { type WeightResult, resolveSteelWeight } from "@/lib/steelWeight";
import WeightsHelpSection from "@/components/weights/WeightsHelpSection";
import WeightsModeTabs from "@/components/weights/WeightsModeTabs";

type WeightMode = "base" | "pipe";
type BaseFormulaGroup = "strip" | "cz" | "bar";
type PipeFormulaGroup = "round" | "rect";
type ConversionSource = "quantity" | "ton" | null;

type ConversionInputs = {
  quantity: string;
  ton: string;
  source: ConversionSource;
};

const PIPE_PRODUCTS = PRODUCT_CATALOG.filter((item) => item.category === "管材");
const BAR_PRODUCTS = PRODUCT_CATALOG.filter((item) =>
  ["flat_bar", "flat_hot_steel", "flat_gi_steel", "round_steel", "round_gi_steel"].includes(
    item.code
  )
);
const BASE_PRODUCTS = [...BASE_PRICE_PRODUCTS, ...BAR_PRODUCTS];

function safeText(v: unknown) {
  return String(v ?? "").trim();
}

function parseNumbers(spec: string) {
  return safeText(spec)
    .replace(/[ΦφØ]/g, "")
    .replace(/[×xX]/g, "*")
    .split("*")
    .map((part) => Number(part))
    .filter((part) => Number.isFinite(part) && part > 0);
}

function normalizePipeSpec(spec: string) {
  return safeText(spec)
    .replace(/[ΦφØ]/g, "")
    .replace(/[×xX]/g, "*")
    .replace(/吋/g, "寸")
    .replace(/寸半/g, "1.5寸")
    .replace(/寸2/g, "1.2寸")
    .replace(/寸5/g, "1.5寸")
    .replace(/\s+/g, "");
}

function toInputValue(value: number | null | undefined) {
  return value == null ? "" : String(value);
}

function toPositiveNumber(value: string) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function formatConversionValue(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "";
  return value.toFixed(2);
}

function resolveMode(value: string | null): WeightMode {
  return value === "pipe" ? "pipe" : "base";
}

function resolvePipeFormulaGroup(productCode?: string | null): PipeFormulaGroup {
  const code = safeText(productCode);
  if (!code) return "round";
  if (
    code === "square_rect_pipe" ||
    code === "galvanized_square_rect_pipe" ||
    code === "strip_galvanized_square_rect_pipe" ||
    code === "zam_square_rect_pipe" ||
    code.includes("square") ||
    code.includes("rect")
  ) {
    return "rect";
  }
  return "round";
}

function isRectPipeCode(productCode?: string | null) {
  return resolvePipeFormulaGroup(productCode) === "rect";
}

function isRoundPipeCode(productCode?: string | null) {
  return resolvePipeFormulaGroup(productCode) === "round";
}

function resolveBaseFormulaGroup(productCode?: string | null): BaseFormulaGroup {
  const code = safeText(productCode);
  if (
    code === "flat_bar" ||
    code === "flat_hot_steel" ||
    code === "flat_gi_steel" ||
    code === "round_steel" ||
    code === "round_gi_steel"
  ) {
    return "bar";
  }
  return code === "c_steel" || code === "z_steel" ? "cz" : "strip";
}

function normalizeCzModel(model: string) {
  return safeText(model).replace(/[×xX]/g, "*").replace(/\s+/g, "");
}

function resolveCzStripWidth(productCode: string, model: string) {
  const item = getCatalogItem(productCode);
  if (!item || !Array.isArray(item.modelList) || !Array.isArray(item.widthList)) return "";
  const normalizedModel = normalizeCzModel(model);
  const index = item.modelList.findIndex((row) => normalizeCzModel(row) === normalizedModel);
  if (index < 0) return "";
  return toInputValue(item.widthList[index]);
}

function resolveCzModel(productCode: string, stripWidth: string) {
  const item = getCatalogItem(productCode);
  if (!item || !Array.isArray(item.modelList) || !Array.isArray(item.widthList)) return "";
  const normalizedWidth = toPositiveNumber(stripWidth);
  if (normalizedWidth == null) return "";
  const index = item.widthList.findIndex((row) => Number(row) === normalizedWidth);
  if (index < 0) return "";
  return safeText(item.modelList[index]);
}

function buildInitialInputs(product: ProductCatalogItem, spec: string, len: string) {
  const numbers = parseNumbers(spec);
  const nextInputs: Record<string, string> = {};

  if (len) nextInputs.L = len;

  switch (product.parseStrategy) {
    case "WT":
      nextInputs.width = toInputValue(numbers[0]);
      nextInputs.thickness = toInputValue(numbers[1]);
      break;
    case "AB_C":
      nextInputs.A = toInputValue(numbers[0]);
      nextInputs.B = toInputValue(numbers[1] ?? numbers[0]);
      nextInputs.C = toInputValue(numbers[2]);
      break;
    case "MAX_MIN":
      nextInputs.diameter = toInputValue(numbers[0]);
      nextInputs.thickness = toInputValue(numbers[1]);
      break;
    case "MODEL_THICKNESS": {
      const parts = safeText(spec).replace(/[×xX]/g, "*").split("*").filter(Boolean);
      if (parts.length >= 2) {
        const model = parts.slice(0, -1).join("*");
        nextInputs.model = model;
        nextInputs.thickness = parts[parts.length - 1] || "";
        nextInputs.stripWidth = resolveCzStripWidth(product.code, model);
      }
      break;
    }
    default:
      if (product.code === "round_steel" || product.code === "round_gi_steel") {
        nextInputs.diameter = toInputValue(numbers[0]);
      }
      break;
  }

  if (!nextInputs.L && product.category === "管材") nextInputs.L = "6";
  if (!nextInputs.L && resolveBaseFormulaGroup(product.code) === "bar") nextInputs.L = "6";
  return nextInputs;
}

function buildPipeInitialInputs(params: {
  product: ProductCatalogItem;
  spec: string;
  len: string;
  od: string;
  t: string;
  a: string;
  b: string;
  c: string;
}) {
  const { product, spec, len, od, t, a, b, c } = params;
  const nextInputs: Record<string, string> = {};

  if (len) nextInputs.L = len;
  else nextInputs.L = "6";

  if (isRoundPipeCode(product.code)) {
    const normalizedSpec = normalizePipeSpec(spec);
    const specNumbers = parseNumbers(normalizedSpec);
    const head = normalizedSpec.split("*").filter(Boolean)[0] || "";
    const aliasDiameter =
      head && /^[0-9.]+寸$|^[0-9]+分$/.test(head)
        ? ({
            "4分": 21.3,
            "6分": 26.9,
            "1寸": 33.7,
            "1.2寸": 42.4,
            "1.5寸": 48.3,
            "2寸": 60.3,
            "2.5寸": 76.1,
            "3寸": 89,
            "4寸": 114.3,
            "5寸": 140,
            "6寸": 165,
          }[head] ?? null)
        : null;

    nextInputs.diameter = od || toInputValue(aliasDiameter ?? specNumbers[0]);
    nextInputs.thickness =
      t || toInputValue(specNumbers.length >= 2 ? specNumbers[specNumbers.length - 1] : null);
    return nextInputs;
  }

  if (isRectPipeCode(product.code)) {
    nextInputs.A = a;
    nextInputs.B = b;
    nextInputs.C = c;
    return nextInputs;
  }

  return buildInitialInputs(product, spec, len);
}

function getPipeFormStrategy(group: PipeFormulaGroup) {
  return group === "rect" ? "AB_C" : "MAX_MIN";
}

function getBaseFormStrategy(group: BaseFormulaGroup) {
  if (group === "bar") return "BAR";
  return group === "cz" ? "MODEL_THICKNESS" : "WT";
}

function calculateWeight(
  product: ProductCatalogItem,
  values: Record<string, string>
): WeightResult | null {
  const strategy = product.parseStrategy;
  const lengthMeter = Number(values.L || 0) || undefined;

  if (strategy === "MODEL_THICKNESS") {
    const stripWidth = Number(values.stripWidth || 0) || null;
    const thickness = Number(values.thickness || 0) || null;

    if (stripWidth != null && thickness != null) {
      return resolveSteelWeight({
        productType: "strip_hot",
        spec: `${stripWidth}*${thickness}`,
        dimensions: {
          widthMm: stripWidth,
          thicknessMm: thickness,
        },
        lengthMeter,
      });
    }
  }

  if (product.code === "round_steel" || product.code === "round_gi_steel") {
    return resolveSteelWeight({
      productType: product.code,
      spec: values.diameter || undefined,
      dimensions: {
        diameterMm: Number(values.diameter || 0) || null,
        outerDiameterMm: Number(values.diameter || 0) || null,
      },
      lengthMeter,
    });
  }

  return resolveSteelWeight({
    productType: product.code,
    spec:
      strategy === "AB_C"
        ? `${values.A || ""}*${values.B || ""}*${values.C || ""}`
        : strategy === "MAX_MIN"
          ? `${values.diameter || ""}*${values.thickness || ""}`
          : strategy === "WT"
            ? `${values.width || ""}*${values.thickness || ""}`
            : strategy === "MODEL_THICKNESS"
              ? `${values.model || ""}*${values.thickness || ""}`
              : undefined,
    dimensions: {
      widthMm: Number(values.width || 0) || null,
      thicknessMm: Number(values.thickness || values.C || 0) || null,
      diameterMm: Number(values.diameter || 0) || null,
      outerDiameterMm: Number(values.diameter || 0) || null,
      sideAMm: Number(values.A || 0) || null,
      sideBMm: Number(values.B || values.A || 0) || null,
      stripWidthMm: Number(values.stripWidth || 0) || null,
    },
    lengthMeter,
  });
}

function hasCompleteWeightInputs(
  mode: WeightMode,
  baseGroup: BaseFormulaGroup,
  pipeGroup: PipeFormulaGroup,
  values: Record<string, string>
) {
  if (mode === "base" && baseGroup === "strip") {
    return (
      toPositiveNumber(values.width || "") != null &&
      toPositiveNumber(values.thickness || "") != null
    );
  }

  if (mode === "base" && baseGroup === "cz") {
    return (
      toPositiveNumber(values.stripWidth || "") != null &&
      toPositiveNumber(values.thickness || "") != null
    );
  }

  if (mode === "base" && baseGroup === "bar") {
    if (values.diameter != null) {
      return (
        toPositiveNumber(values.diameter || "") != null && toPositiveNumber(values.L || "") != null
      );
    }
    return (
      toPositiveNumber(values.width || "") != null &&
      toPositiveNumber(values.thickness || "") != null &&
      toPositiveNumber(values.L || "") != null
    );
  }

  if (mode === "pipe" && pipeGroup === "round") {
    return (
      toPositiveNumber(values.diameter || "") != null &&
      toPositiveNumber(values.thickness || "") != null &&
      toPositiveNumber(values.L || "") != null
    );
  }

  if (mode === "pipe" && pipeGroup === "rect") {
    return (
      toPositiveNumber(values.A || "") != null &&
      toPositiveNumber(values.B || "") != null &&
      toPositiveNumber(values.C || "") != null &&
      toPositiveNumber(values.L || "") != null
    );
  }

  return false;
}

function formatMetricValue(value: number | null, unit: string) {
  if (value == null || !Number.isFinite(value) || value <= 0) return "---";
  return `${value.toFixed(3)} ${unit}`;
}

export default function UniversalWeightCalculator() {
  const searchParams = useSearchParams();
  const mode = resolveMode(searchParams.get("mode"));
  const queryCode = resolveProductCode(searchParams.get("code")) || "";
  const querySpec = safeText(searchParams.get("spec"));
  const queryLen = safeText(searchParams.get("len"));
  const queryOd = safeText(searchParams.get("od"));
  const queryT = safeText(searchParams.get("t"));
  const queryA = safeText(searchParams.get("a"));
  const queryB = safeText(searchParams.get("b"));
  const queryC = safeText(searchParams.get("c"));

  const [baseGroup, setBaseGroup] = useState<BaseFormulaGroup>("strip");
  const [pipeGroup, setPipeGroup] = useState<PipeFormulaGroup>("round");
  const [pipeGroupTouched, setPipeGroupTouched] = useState(false);

  const products = useMemo(() => {
    if (mode === "base") {
      return BASE_PRODUCTS.filter((item) => resolveBaseFormulaGroup(item.code) === baseGroup);
    }
    if (mode !== "pipe") return BASE_PRODUCTS;
    return PIPE_PRODUCTS.filter((item) => resolvePipeFormulaGroup(item.code) === pipeGroup);
  }, [baseGroup, mode, pipeGroup]);

  const [selectedProduct, setSelectedProduct] = useState<ProductCatalogItem | null>(
    products[0] || null
  );
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [conversionInputs, setConversionInputs] = useState<ConversionInputs>({
    quantity: "",
    ton: "",
    source: null,
  });

  useEffect(() => {
    if (mode !== "base") return;
    setBaseGroup(resolveBaseFormulaGroup(queryCode));
  }, [mode, queryCode]);

  useEffect(() => {
    if (mode !== "pipe") return;
    setPipeGroup(resolvePipeFormulaGroup(queryCode));
    setPipeGroupTouched(false);
  }, [mode, queryCode]);

  useEffect(() => {
    const nextProduct = products.find((item) => item.code === queryCode) || products[0] || null;
    setSelectedProduct(nextProduct);
    setConversionInputs({ quantity: "", ton: "", source: null });

    if (!nextProduct) {
      setInputs({});
      return;
    }

    if (mode === "pipe") {
      const canApplyQuery = !pipeGroupTouched && resolvePipeFormulaGroup(queryCode) === pipeGroup;
      setInputs(
        canApplyQuery
          ? buildPipeInitialInputs({
              product: nextProduct,
              spec: querySpec,
              len: queryLen,
              od: queryOd,
              t: queryT,
              a: queryA,
              b: queryB,
              c: queryC,
            })
          : { L: queryLen || "6" }
      );
      return;
    }

    setInputs(buildInitialInputs(nextProduct, querySpec, queryLen));
  }, [
    products,
    queryA,
    queryB,
    queryC,
    queryCode,
    queryLen,
    queryOd,
    querySpec,
    queryT,
    mode,
    pipeGroup,
    pipeGroupTouched,
  ]);

  const hasCompleteInputs = useMemo(
    () => hasCompleteWeightInputs(mode, baseGroup, pipeGroup, inputs),
    [baseGroup, inputs, mode, pipeGroup]
  );

  const result = useMemo(() => {
    if (!selectedProduct || !hasCompleteInputs) return null;
    return calculateWeight(selectedProduct, inputs);
  }, [hasCompleteInputs, inputs, selectedProduct]);

  const usesPieceOutput = mode === "pipe" || (mode === "base" && baseGroup === "bar");

  const primaryValue = useMemo(() => {
    if (!result) return null;
    if (usesPieceOutput) return result.kgPerPiece ?? null;
    return result.kgPerMeter ?? null;
  }, [result, usesPieceOutput]);

  const tonOutput = useMemo(() => {
    if (!result) return null;
    if (usesPieceOutput) {
      const pieceWeight = result.kgPerPiece ?? null;
      return pieceWeight && pieceWeight > 0 ? 1000 / pieceWeight : null;
    }
    const meterWeight = result.kgPerMeter ?? null;
    return meterWeight && meterWeight > 0 ? 1000 / meterWeight : null;
  }, [result, usesPieceOutput]);

  const conversionUnitWeight = primaryValue && primaryValue > 0 ? primaryValue : null;

  useEffect(() => {
    if (!conversionUnitWeight || !conversionInputs.source) return;

    setConversionInputs((prev) => {
      if (prev.source === "quantity") {
        const quantity = toPositiveNumber(prev.quantity);
        const ton =
          quantity == null ? "" : formatConversionValue((quantity * conversionUnitWeight) / 1000);
        return ton === prev.ton ? prev : { ...prev, ton };
      }

      const ton = toPositiveNumber(prev.ton);
      const quantity =
        ton == null ? "" : formatConversionValue((ton * 1000) / conversionUnitWeight);
      return quantity === prev.quantity ? prev : { ...prev, quantity };
    });
  }, [conversionInputs.source, conversionUnitWeight]);

  const modeTitle = mode === "pipe" ? "管类理论重量计算" : "基础价格类理论重量计算";
  const modeDesc =
    mode === "pipe"
      ? "面向钢材销售与采购场景，按当前规格与长度实时换算支重和一吨出多少支。"
      : "适用于带钢、卷板、C/Z 型钢、扁钢、圆钢的业务测算，实时换算米重、支重和吨数。";

  function updateInput(key: string, value: string) {
    const isThicknessInput = key === "thickness" || key === "C";
    if (!isThicknessInput) {
      setConversionInputs({ quantity: "", ton: "", source: null });
    }

    setInputs((prev) => {
      const next = { ...prev, [key]: value };
      if (selectedProduct?.parseStrategy === "MODEL_THICKNESS") {
        if (key === "model") {
          next.stripWidth = resolveCzStripWidth(selectedProduct.code, value);
        }
        if (key === "stripWidth") {
          next.model = resolveCzModel(selectedProduct.code, value);
        }
      }
      return next;
    });
  }

  function updateQuantity(value: string) {
    const quantity = toPositiveNumber(value);
    const ton =
      quantity != null && conversionUnitWeight != null
        ? formatConversionValue((quantity * conversionUnitWeight) / 1000)
        : "";
    setConversionInputs({ quantity: value, ton, source: "quantity" });
  }

  function updateTon(value: string) {
    const ton = toPositiveNumber(value);
    const quantity =
      ton != null && conversionUnitWeight != null
        ? formatConversionValue((ton * 1000) / conversionUnitWeight)
        : "";
    setConversionInputs({ quantity, ton: value, source: "ton" });
  }

  function renderInputFields(product: ProductCatalogItem) {
    const strategy =
      mode === "pipe"
        ? getPipeFormStrategy(pipeGroup)
        : mode === "base"
          ? getBaseFormStrategy(baseGroup)
          : product.parseStrategy;

    switch (strategy) {
      case "BAR":
        if (product.code === "round_steel" || product.code === "round_gi_steel") {
          return (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">品种</label>
                <select
                  value={selectedProduct?.code || ""}
                  onChange={(e) => {
                    const nextProduct =
                      BAR_PRODUCTS.find((item) => item.code === e.target.value) || null;
                    setSelectedProduct(nextProduct);
                    setInputs(nextProduct ? buildInitialInputs(nextProduct, "", "6") : {});
                    setConversionInputs({ quantity: "", ton: "", source: null });
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  {BAR_PRODUCTS.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">直径 (mm)</label>
                <input
                  type="number"
                  value={inputs.diameter || ""}
                  onChange={(e) => updateInput("diameter", e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="例如: 16"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  长度 (m) <span className="text-xs text-gray-400 font-normal">默认 6</span>
                </label>
                <input
                  type="number"
                  value={inputs.L || ""}
                  onChange={(e) => updateInput("L", e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="6"
                />
              </div>
            </div>
          );
        }

        return (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">品种</label>
              <select
                value={selectedProduct?.code || ""}
                onChange={(e) => {
                  const nextProduct =
                    BAR_PRODUCTS.find((item) => item.code === e.target.value) || null;
                  setSelectedProduct(nextProduct);
                  setInputs(nextProduct ? buildInitialInputs(nextProduct, "", "6") : {});
                  setConversionInputs({ quantity: "", ton: "", source: null });
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                {BAR_PRODUCTS.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">宽度 (mm)</label>
              <input
                type="number"
                value={inputs.width || ""}
                onChange={(e) => updateInput("width", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 40"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">厚度 (mm)</label>
              <input
                type="number"
                value={inputs.thickness || ""}
                onChange={(e) => updateInput("thickness", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 4"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                长度 (m) <span className="text-xs text-gray-400 font-normal">默认 6</span>
              </label>
              <input
                type="number"
                value={inputs.L || ""}
                onChange={(e) => updateInput("L", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="6"
              />
            </div>
          </div>
        );

      case "WT":
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">宽度 (mm)</label>
              <input
                type="number"
                value={inputs.width || ""}
                onChange={(e) => updateInput("width", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 355"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">厚度 (mm)</label>
              <input
                type="number"
                value={inputs.thickness || ""}
                onChange={(e) => updateInput("thickness", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 2.5"
              />
            </div>
          </div>
        );

      case "AB_C":
        return (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">边长 A (mm)</label>
              <input
                type="number"
                value={inputs.A || ""}
                onChange={(e) => updateInput("A", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 40"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">边宽 B (mm)</label>
              <input
                type="number"
                value={inputs.B || ""}
                onChange={(e) => updateInput("B", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 40"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">壁厚 (mm)</label>
              <input
                type="number"
                value={inputs.C || ""}
                onChange={(e) => updateInput("C", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 2.5"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">长度 (m)</label>
              <input
                type="number"
                value={inputs.L || ""}
                onChange={(e) => updateInput("L", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="默认 6"
              />
            </div>
          </div>
        );

      case "MAX_MIN":
        return (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">外径 (mm)</label>
              <input
                type="number"
                value={inputs.diameter || ""}
                onChange={(e) => updateInput("diameter", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 48"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">壁厚 (mm)</label>
              <input
                type="number"
                value={inputs.thickness || ""}
                onChange={(e) => updateInput("thickness", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 3.0"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">长度 (m)</label>
              <input
                type="number"
                value={inputs.L || ""}
                onChange={(e) => updateInput("L", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="默认 6"
              />
            </div>
          </div>
        );

      case "MODEL_THICKNESS":
        return (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">型号</label>
              <div className="relative">
                <input
                  value={inputs.model || ""}
                  onChange={(e) => updateInput("model", e.target.value)}
                  className="w-full px-3 py-2 pr-12 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="例如: 160*60*20"
                />
                <select
                  aria-label="选择 C/Z 型钢型号"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) updateInput("model", e.target.value);
                  }}
                  className="peer absolute inset-y-0 right-0 z-10 w-12 cursor-pointer opacity-0"
                >
                  <option value="" className="text-gray-900">
                    选择型号
                  </option>
                  {(product.modelList || []).map((model) => (
                    <option key={model} value={model} className="text-gray-900">
                      {model}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-lg border-l border-gray-200 bg-gray-50 text-gray-600 peer-focus:ring-2 peer-focus:ring-blue-500">
                  <ChevronDown className="h-5 w-5" aria-hidden="true" />
                </span>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">展开宽 (mm)</label>
              <input
                type="number"
                value={inputs.stripWidth || ""}
                onChange={(e) => updateInput("stripWidth", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 295"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">厚度 (mm)</label>
              <input
                type="number"
                value={inputs.thickness || ""}
                onChange={(e) => updateInput("thickness", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 2.5"
              />
            </div>
          </div>
        );

      default:
        return <div className="text-sm text-gray-500">当前产品暂不支持在此页直接计算。</div>;
    }
  }

  return (
    <div className="bg-[#f8f9fa] min-h-screen">
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="text-center mb-10">
          <h1 className="text-3xl lg:text-4xl font-extrabold text-gray-900 mb-4">{modeTitle}</h1>
          <p className="text-base text-gray-600 max-w-3xl mx-auto">{modeDesc}</p>
        </div>

        <WeightsModeTabs active={mode} />

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
          {mode === "base" ? (
            <div className="mb-6">
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setBaseGroup("strip");
                    setConversionInputs({ quantity: "", ton: "", source: null });
                    const nextProducts = BASE_PRODUCTS.filter(
                      (item) => resolveBaseFormulaGroup(item.code) === "strip"
                    );
                    const nextProduct = nextProducts[0] || null;
                    setSelectedProduct(nextProduct);
                    setInputs(nextProduct ? buildInitialInputs(nextProduct, "", "") : {});
                  }}
                  className={`px-4 py-2 rounded-xl border text-sm font-bold transition ${
                    baseGroup === "strip"
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                  }`}
                >
                  带钢类
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBaseGroup("cz");
                    setConversionInputs({ quantity: "", ton: "", source: null });
                    const nextProducts = BASE_PRODUCTS.filter(
                      (item) => resolveBaseFormulaGroup(item.code) === "cz"
                    );
                    const nextProduct = nextProducts[0] || null;
                    setSelectedProduct(nextProduct);
                    setInputs(nextProduct ? buildInitialInputs(nextProduct, "", "") : {});
                  }}
                  className={`px-4 py-2 rounded-xl border text-sm font-bold transition ${
                    baseGroup === "cz"
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                  }`}
                >
                  C/Z 型钢
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBaseGroup("bar");
                    setConversionInputs({ quantity: "", ton: "", source: null });
                    const nextProduct = BAR_PRODUCTS[0] || null;
                    setSelectedProduct(nextProduct);
                    setInputs(nextProduct ? buildInitialInputs(nextProduct, "", "6") : {});
                  }}
                  className={`px-4 py-2 rounded-xl border text-sm font-bold transition ${
                    baseGroup === "bar"
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                  }`}
                >
                  扁钢/圆钢
                </button>
              </div>

              <p className="mt-3 text-sm text-gray-500">
                {baseGroup === "strip"
                  ? "带钢类适用于热轧带钢、镀锌带钢、镀锌卷板、彩涂卷等宽厚计算场景。"
                  : baseGroup === "cz"
                    ? "C/Z 型钢支持型号辅助带出展开宽，也支持直接输入展开宽和厚度计算。"
                    : "扁钢按宽度和厚度计算，圆钢按直径计算，统一放在基础计算入口。"}
              </p>
            </div>
          ) : null}

          {mode === "pipe" ? (
            <div className="mb-6">
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setPipeGroupTouched(true);
                    setPipeGroup("round");
                    setConversionInputs({ quantity: "", ton: "", source: null });
                    const nextProducts = PIPE_PRODUCTS.filter(
                      (item) => resolvePipeFormulaGroup(item.code) === "round"
                    );
                    const nextProduct = nextProducts[0] || null;
                    setSelectedProduct(nextProduct);
                    setInputs({ L: inputs.L || queryLen || "6" });
                  }}
                  className={`px-4 py-2 rounded-xl border text-sm font-bold transition ${
                    pipeGroup === "round"
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                  }`}
                >
                  圆管
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPipeGroupTouched(true);
                    setPipeGroup("rect");
                    setConversionInputs({ quantity: "", ton: "", source: null });
                    const nextProducts = PIPE_PRODUCTS.filter(
                      (item) => resolvePipeFormulaGroup(item.code) === "rect"
                    );
                    const nextProduct = nextProducts[0] || null;
                    setSelectedProduct(nextProduct);
                    setInputs({ L: inputs.L || queryLen || "6" });
                  }}
                  className={`px-4 py-2 rounded-xl border text-sm font-bold transition ${
                    pipeGroup === "rect"
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                  }`}
                >
                  方矩管
                </button>
              </div>

              <p className="mt-3 text-sm text-gray-500">
                {pipeGroup === "round"
                  ? "圆管模式适用于焊管、镀锌管、镀锌带圆管等圆管类产品。"
                  : "方矩管模式适用于方管、方矩管、镀锌方矩管、锌铝镁方矩管等产品。"}
              </p>
            </div>
          ) : null}

          {mode !== "pipe" && mode !== "base" ? (
            <>
              <h2 className="text-xl font-bold text-gray-900 mb-4">选择产品类型</h2>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {products.map((product) => (
                  <button
                    key={product.code}
                    onClick={() => {
                      setSelectedProduct(product);
                      setInputs(buildInitialInputs(product, "", ""));
                      setConversionInputs({ quantity: "", ton: "", source: null });
                    }}
                    className={`p-3 rounded-lg border text-sm font-medium transition-colors ${
                      selectedProduct?.code === product.code
                        ? "border-blue-500 bg-blue-50 text-blue-700"
                        : "border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50"
                    }`}
                  >
                    <div>{product.label}</div>
                    <div className="text-xs text-gray-500 mt-1">
                      {product.parseStrategy || "规格查表"}
                    </div>
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </div>

        {selectedProduct ? (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div>
                <h2 className="text-xl font-bold text-gray-900">{selectedProduct.label}</h2>
                <p className="text-sm text-gray-500 mt-1">
                  {mode === "pipe"
                    ? "适合销售报价、采购核算时快速确认单支重量和吨出支数。"
                    : baseGroup === "bar"
                      ? "适合扁钢、圆钢快速确认支重和吨出支数。"
                      : "适合带钢、卷板、C/Z 型钢快速确认米重和吨出米数。"}
                </p>
              </div>
              <span className="text-xs px-3 py-1 rounded-full bg-slate-50 border border-slate-100 text-gray-600 font-semibold">
                {selectedProduct.code}
              </span>
            </div>

            <div className="mb-6">{renderInputFields(selectedProduct)}</div>

            {result && conversionUnitWeight ? (
              <div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-blue-50 rounded-lg p-4 border border-blue-100">
                    <div className="text-sm text-blue-600 font-medium mb-1">
                      {usesPieceOutput ? "支重" : "米重"}
                    </div>
                    <div className="text-2xl font-bold text-blue-900">
                      {formatMetricValue(primaryValue, usesPieceOutput ? "kg/支" : "kg/m")}
                    </div>
                  </div>
                  <div className="bg-green-50 rounded-lg p-4 border border-green-100">
                    <div className="text-sm text-green-600 font-medium mb-1">
                      {usesPieceOutput ? "一吨出多少支" : "一吨出多少米"}
                    </div>
                    <div className="text-2xl font-bold text-green-900">
                      {tonOutput != null && Number.isFinite(tonOutput) && tonOutput > 0
                        ? usesPieceOutput
                          ? `${tonOutput.toFixed(2)} 支`
                          : `${tonOutput.toFixed(2)} 米`
                        : "---"}
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {usesPieceOutput ? "支数" : "米数"}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={conversionInputs.quantity}
                      onChange={(event) => updateQuantity(event.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      placeholder={usesPieceOutput ? "输入支数" : "输入米数"}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">吨数</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={conversionInputs.ton}
                      onChange={(event) => updateTon(event.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      placeholder="输入吨数"
                    />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-gray-500">
                  {usesPieceOutput && result.kgPerMeter != null ? (
                    <span>米重：{result.kgPerMeter.toFixed(3)} kg/m</span>
                  ) : null}
                  {usesPieceOutput && result.defaultLengthMeter ? (
                    <span>按 {result.defaultLengthMeter} 米长度换算支重</span>
                  ) : null}
                  <span>来源：{result.source}</span>
                  {result.source === "pending" && result.note ? <span>{result.note}</span> : null}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-6 text-sm text-gray-500">
                输入规格参数后即可实时计算。
              </div>
            )}
          </div>
        ) : null}

        <WeightsHelpSection mode={mode} />
      </div>
    </div>
  );
}
