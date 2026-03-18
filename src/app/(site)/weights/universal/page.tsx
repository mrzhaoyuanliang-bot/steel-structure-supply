// src/app/(site)/weights/universal/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BASE_PRICE_PRODUCTS,
  PRODUCT_CATALOG,
  getCatalogItem,
  resolveProductCode,
  type ProductCatalogItem,
} from "@/lib/productCatalog";
import { type WeightResult, resolveSteelWeight } from "@/lib/steelWeight";

type WeightMode = "base" | "pipe";

const PIPE_PRODUCTS = PRODUCT_CATALOG.filter((item) => item.category === "管材");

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

function toInputValue(value: number | null | undefined) {
  return value == null ? "" : String(value);
}

function resolveMode(value: string | null): WeightMode {
  return value === "pipe" ? "pipe" : "base";
}

function resolveCzStripWidth(productCode: string, model: string) {
  const item = getCatalogItem(productCode);
  if (!item || !Array.isArray(item.modelList) || !Array.isArray(item.widthList)) return "";
  const index = item.modelList.findIndex((row) => safeText(row) === safeText(model));
  if (index < 0) return "";
  return toInputValue(item.widthList[index]);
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
      break;
  }

  if (!nextInputs.L && product.category === "管材") nextInputs.L = "6";
  return nextInputs;
}

function calculateWeight(product: ProductCatalogItem, values: Record<string, string>): WeightResult | null {
  const strategy = product.parseStrategy;
  const lengthMeter = Number(values.L || 0) || undefined;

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

  const products = useMemo(
    () => (mode === "pipe" ? PIPE_PRODUCTS : BASE_PRICE_PRODUCTS),
    [mode]
  );

  const [selectedProduct, setSelectedProduct] = useState<ProductCatalogItem | null>(products[0] || null);
  const [inputs, setInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    const nextProduct = products.find((item) => item.code === queryCode) || products[0] || null;
    setSelectedProduct(nextProduct);
    setInputs(nextProduct ? buildInitialInputs(nextProduct, querySpec, queryLen) : {});
  }, [products, queryCode, querySpec, queryLen]);

  const result = useMemo(() => {
    if (!selectedProduct) return null;
    return calculateWeight(selectedProduct, inputs);
  }, [inputs, selectedProduct]);

  const primaryValue = useMemo(() => {
    if (!result) return null;
    if (mode === "pipe") return result.kgPerPiece ?? null;
    return result.kgPerMeter ?? null;
  }, [mode, result]);

  const tonOutput = useMemo(() => {
    if (!result) return null;
    if (mode === "pipe") {
      const pieceWeight = result.kgPerPiece ?? null;
      return pieceWeight && pieceWeight > 0 ? 1000 / pieceWeight : null;
    }
    const meterWeight = result.kgPerMeter ?? null;
    return meterWeight && meterWeight > 0 ? 1000 / meterWeight : null;
  }, [mode, result]);

  const modeTitle = mode === "pipe" ? "管类理论重量计算" : "基础价格类理论重量计算";
  const modeDesc =
    mode === "pipe"
      ? "面向钢材销售与采购场景，按当前规格与长度实时换算支重和一吨出多少支。"
      : "适用于带钢、卷板、C/Z 型钢的业务测算，实时换算米重和一吨出多少米。";

  function updateInput(key: string, value: string) {
    setInputs((prev) => {
      const next = { ...prev, [key]: value };
      if (selectedProduct?.parseStrategy === "MODEL_THICKNESS" && key === "model") {
        next.stripWidth = resolveCzStripWidth(selectedProduct.code, value);
      }
      return next;
    });
  }

  function renderInputFields(product: ProductCatalogItem) {
    switch (product.parseStrategy) {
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
              <input
                value={inputs.model || ""}
                onChange={(e) => updateInput("model", e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 160*60*20"
              />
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

        <div className="flex flex-wrap gap-3 mb-6">
          <Link
            href="/weights/universal?mode=base"
            className={`px-4 py-2 rounded-xl border text-sm font-bold transition ${
              mode === "base"
                ? "border-blue-500 bg-blue-50 text-blue-700"
                : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
            }`}
          >
            基础价格类
          </Link>
          <Link
            href="/weights/universal?mode=pipe"
            className={`px-4 py-2 rounded-xl border text-sm font-bold transition ${
              mode === "pipe"
                ? "border-blue-500 bg-blue-50 text-blue-700"
                : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
            }`}
          >
            管类
          </Link>
          <Link
            href="/weights/weight-steel-section"
            className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-gray-700 text-sm font-bold hover:border-gray-300 transition"
          >
            型钢理论重量表
          </Link>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">选择产品类型</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {products.map((product) => (
              <button
                key={product.code}
                onClick={() => {
                  setSelectedProduct(product);
                  setInputs(buildInitialInputs(product, "", mode === "pipe" ? "6" : ""));
                }}
                className={`p-3 rounded-lg border text-sm font-medium transition-colors ${
                  selectedProduct?.code === product.code
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50"
                }`}
              >
                <div>{product.label}</div>
                <div className="text-xs text-gray-500 mt-1">{product.parseStrategy || "规格查表"}</div>
              </button>
            ))}
          </div>
        </div>

        {selectedProduct ? (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div>
                <h2 className="text-xl font-bold text-gray-900">{selectedProduct.label}</h2>
                <p className="text-sm text-gray-500 mt-1">
                  {mode === "pipe"
                    ? "适合销售报价、采购核算时快速确认单支重量和吨出支数。"
                    : "适合带钢、卷板、C/Z 型钢快速确认米重和吨出米数。"}
                </p>
              </div>
              <span className="text-xs px-3 py-1 rounded-full bg-slate-50 border border-slate-100 text-gray-600 font-semibold">
                {selectedProduct.code}
              </span>
            </div>

            <div className="mb-6">{renderInputFields(selectedProduct)}</div>

            {result ? (
              <div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-blue-50 rounded-lg p-4 border border-blue-100">
                    <div className="text-sm text-blue-600 font-medium mb-1">
                      {mode === "pipe" ? "支重" : "米重"}
                    </div>
                    <div className="text-2xl font-bold text-blue-900">
                      {formatMetricValue(primaryValue, mode === "pipe" ? "kg/支" : "kg/m")}
                    </div>
                  </div>
                  <div className="bg-green-50 rounded-lg p-4 border border-green-100">
                    <div className="text-sm text-green-600 font-medium mb-1">
                      {mode === "pipe" ? "一吨出多少支" : "一吨出多少米"}
                    </div>
                    <div className="text-2xl font-bold text-green-900">
                      {tonOutput != null && Number.isFinite(tonOutput) && tonOutput > 0
                        ? mode === "pipe"
                          ? `${tonOutput.toFixed(2)} 支`
                          : `${tonOutput.toFixed(2)} 米`
                        : "---"}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-gray-500">
                  {mode === "pipe" && result.kgPerMeter != null ? (
                    <span>米重：{result.kgPerMeter.toFixed(3)} kg/m</span>
                  ) : null}
                  {mode === "pipe" && result.defaultLengthMeter ? (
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
      </div>
    </div>
  );
}
