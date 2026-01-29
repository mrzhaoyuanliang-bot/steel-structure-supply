// src/app/(site)/weights/universal/page.tsx
"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";

type ProductType = {
  code: string;
  label: string;
  category: string;
  parseStrategy?: string;
  alias: string[];
};

type CalculationResult = {
  meterWeight: number; // kg/m
  pieceWeight: number; // kg (固定1000米长度)
  formula: string;
  isValid: boolean;
};

export default function UniversalWeightCalculator() {
  const [selectedProduct, setSelectedProduct] = useState<ProductType | null>(null);
  const [inputs, setInputs] = useState<Record<string, string>>({});

  // 钢材密度 (g/cm³)
  const STEEL_DENSITY = 7.85;

  const products = PRODUCT_CATALOG.filter((item) => item.enableMatrix);

  const result = useMemo(() => {
    if (!selectedProduct) return null;
    return calculateWeight(selectedProduct, inputs, 1000); // 固定1000米长度
  }, [selectedProduct, inputs]);

  function calculateWeight(
    product: ProductType,
    inputs: Record<string, string>,
    lengthM: number
  ): CalculationResult {
    const strategy = product.parseStrategy;
    let meterWeight = 0;
    let formula = "";

    try {
      switch (strategy) {
        case "WT": // 宽度×厚度 (带钢/卷板)
          const width = parseFloat(inputs.width || "0");
          const thickness = parseFloat(inputs.thickness || "0");
          meterWeight = (width * thickness * STEEL_DENSITY) / 1000; // mm² -> m²
          formula = `${width} × ${thickness} × ${STEEL_DENSITY} ÷ 1000`;
          break;

        case "AB_C": // 长×宽×厚 (方管/矩管)
          const A = parseFloat(inputs.A || "0");
          const B = parseFloat(inputs.B || "0");
          const C = parseFloat(inputs.C || "0");
          if (product.category === "管材") {
            // 管材：((A+B)×2-C)×C×密度÷1000
            meterWeight = (((A + B) * 2 - C) * C * STEEL_DENSITY) / 1000;
            formula = `((${A} + ${B}) × 2 - ${C}) × ${C} × ${STEEL_DENSITY} ÷ 1000`;
          } else {
            // 实心矩形
            meterWeight = (A * B * C * STEEL_DENSITY) / 1000000;
            formula = `${A} × ${B} × ${C} × ${STEEL_DENSITY} ÷ 1000000`;
          }
          break;

        case "MAX_MIN": // 圆管
          const diameter = parseFloat(inputs.diameter || "0");
          const thickness2 = parseFloat(inputs.thickness || "0");
          meterWeight = ((diameter - thickness2) * thickness2 * Math.PI * STEEL_DENSITY) / 1000000;
          formula = `(${diameter} - ${thickness2}) × ${thickness2} × π × ${STEEL_DENSITY} ÷ 1000000`;
          break;

        case "MODEL_THICKNESS": // C/Z型钢 (展开宽×厚度)
          const stripWidth = parseFloat(inputs.stripWidth || "0");
          const thickness3 = parseFloat(inputs.thickness || "0");
          meterWeight = (stripWidth * thickness3 * STEEL_DENSITY) / 1000; // mm² -> m²
          formula = `展开宽 × 厚度 × ${STEEL_DENSITY} ÷ 1000`;
          break;

        case "STEEL_HASH_RANGE": // 型钢查表
          meterWeight = 0; // 需要查表，这里只显示公式说明
          formula = "请查阅理论重量表（具体规格型号）";
          break;

        default:
          formula = "未知规格类型";
      }
    } catch {
      return {
        meterWeight: 0,
        pieceWeight: 0,
        formula: "计算错误",
        isValid: false,
      };
    }

    const pieceWeight = meterWeight * lengthM;

    return {
      meterWeight: Math.round(meterWeight * 1000) / 1000,
      pieceWeight: Math.round(pieceWeight * 1000) / 1000,
      formula,
      isValid: meterWeight > 0,
    };
  }

  function renderInputFields(product: ProductType) {
    const strategy = product.parseStrategy;

    switch (strategy) {
      case "WT":
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">宽度 (mm)</label>
              <input
                type="number"
                value={inputs.width || ""}
                onChange={(e) => setInputs({ ...inputs, width: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 355"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">厚度 (mm)</label>
              <input
                type="number"
                value={inputs.thickness || ""}
                onChange={(e) => setInputs({ ...inputs, thickness: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 2.0"
              />
            </div>
          </div>
        );

      case "AB_C":
        return (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {product.category === "管材" ? "长度 (mm)" : "宽度 (mm)"}
              </label>
              <input
                type="number"
                value={inputs.A || ""}
                onChange={(e) => setInputs({ ...inputs, A: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 40"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {product.category === "管材" ? "宽度 (mm)" : "高度 (mm)"}
              </label>
              <input
                type="number"
                value={inputs.B || ""}
                onChange={(e) => setInputs({ ...inputs, B: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 40"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {product.category === "管材" ? "厚度 (mm)" : "厚度 (mm)"}
              </label>
              <input
                type="number"
                value={inputs.C || ""}
                onChange={(e) => setInputs({ ...inputs, C: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 2.0"
              />
            </div>
          </div>
        );

      case "MAX_MIN":
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">外径 (mm)</label>
              <input
                type="number"
                value={inputs.diameter || ""}
                onChange={(e) => setInputs({ ...inputs, diameter: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 48"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">厚度 (mm)</label>
              <input
                type="number"
                value={inputs.thickness || ""}
                onChange={(e) => setInputs({ ...inputs, thickness: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 3.0"
              />
            </div>
          </div>
        );

      case "MODEL_THICKNESS":
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">展开宽 (mm)</label>
              <input
                type="number"
                value={inputs.stripWidth || ""}
                onChange={(e) => setInputs({ ...inputs, stripWidth: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 100"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">厚度 (mm)</label>
              <input
                type="number"
                value={inputs.thickness || ""}
                onChange={(e) => setInputs({ ...inputs, thickness: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如: 2.5"
              />
            </div>
          </div>
        );

      default:
        return (
          <div className="text-center py-8 text-gray-500">
            <p>此规格类型需要查阅理论重量表</p>
            <p className="text-sm mt-2">请选择具体规格型号</p>
          </div>
        );
    }
  }

  return (
    <div className="bg-[#f8f9fa] min-h-screen">
      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-10">
          <h1 className="text-3xl lg:text-4xl font-extrabold text-gray-900 mb-4">
            理论重量计算公式大全
          </h1>
          <p className="text-base text-gray-600 max-w-3xl mx-auto">
            支持所有钢材产品的理论重量计算，包括带钢、卷板、管材、型钢等。输入规格参数，实时计算米重。
          </p>
        </div>

        {/* 产品选择 */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">选择产品类型</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {products.map((product) => (
              <button
                key={product.code}
                onClick={() => {
                  setSelectedProduct(product);
                  setInputs({});
                }}
                className={`p-3 rounded-lg border text-sm font-medium transition-colors ${
                  selectedProduct?.code === product.code
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50"
                }`}
              >
                <div>{product.label}</div>
                <div className="text-xs text-gray-500 mt-1">{product.parseStrategy}</div>
              </button>
            ))}
          </div>
        </div>

        {/* 计算器 */}
        {selectedProduct && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
            <h2 className="text-xl font-bold text-gray-900 mb-6">
              {selectedProduct.label} - 重量计算
            </h2>

            {/* 输入字段 */}
            <div className="mb-6">{renderInputFields(selectedProduct)}</div>

            {/* 计算结果 */}
            {result && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-blue-50 rounded-lg p-4 border border-blue-100">
                  <div className="text-sm text-blue-600 font-medium mb-1">米重</div>
                  <div className="text-2xl font-bold text-blue-900">
                    {result.isValid ? `${result.meterWeight} kg/m` : "---"}
                  </div>
                </div>
                <div className="bg-green-50 rounded-lg p-4 border border-green-100">
                  <div className="text-sm text-green-600 font-medium mb-1">一吨出多少米</div>
                  <div className="text-2xl font-bold text-green-900">
                    {result.isValid && result.meterWeight > 0
                      ? (1000 / result.meterWeight).toFixed(1) + " 米"
                      : "---"}
                  </div>
                </div>
                <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
                  <div className="text-sm text-gray-600 font-medium mb-1">计算公式</div>
                  <div className="text-xs font-mono text-gray-700">{result.formula}</div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 公式说明 */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">常用计算公式</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-3">基础公式</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="font-medium">方管</span>
                  <span className="font-mono text-gray-600">(边长×4-厚度)×厚度×7.85÷1000</span>
                </div>
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="font-medium">矩管</span>
                  <span className="font-mono text-gray-600">(长+宽-厚度)×厚度×2×7.85÷1000</span>
                </div>
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="font-medium">圆管</span>
                  <span className="font-mono text-gray-600">(外径-厚度)×厚度×π×7.85÷1000000</span>
                </div>
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="font-medium">等边角钢</span>
                  <span className="font-mono text-gray-600">边厚×(边宽×2-边厚)×7.85÷1000</span>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-3">特殊规格</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="font-medium">C型钢</span>
                  <span className="font-mono text-gray-600">展开宽×厚度×7.85÷1000</span>
                </div>
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="font-medium">Z型钢</span>
                  <span className="font-mono text-gray-600">展开宽×厚度×7.85÷1000</span>
                </div>
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="font-medium">带钢/卷板</span>
                  <span className="font-mono text-gray-600">宽度×厚度×7.85÷1000</span>
                </div>
                <div className="flex justify-between py-2 border-b border-gray-100">
                  <span className="font-medium">型钢理论</span>
                  <span className="font-mono text-gray-600">查阅理论重量表</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 p-4 bg-amber-50 rounded-lg border border-amber-100">
            <h4 className="font-bold text-amber-900 mb-2">计算说明</h4>
            <ul className="text-sm text-amber-800 space-y-1">
              <li>• 密度统一采用 7.85g/cm³（碳钢标准密度）</li>
              <li>• 长度单位：毫米(mm)，重量单位：kg/m</li>
              <li>• 支重计算：一吨钢材对应的长度</li>
              <li>• C/Z型钢使用展开宽度计算，更准确</li>
              <li>• 型钢复杂规格建议查阅理论重量表</li>
              <li>• 实际重量可能因材质、公差等因素略有差异</li>
            </ul>
          </div>
        </div>

        {/* 快速导航 */}
        <div className="mt-12 text-center">
          <div className="flex flex-wrap gap-3 justify-center">
            <Link
              href="/products"
              className="inline-flex items-center px-6 py-3 rounded-xl bg-gray-900 hover:bg-gray-800 text-white font-medium transition-colors"
            >
              返回产品中心
            </Link>
            <Link
              href="/prices"
              className="inline-flex items-center px-6 py-3 rounded-xl border border-gray-200 bg-white hover:border-gray-300 text-gray-700 font-medium transition-colors"
            >
              查看实时价格
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
