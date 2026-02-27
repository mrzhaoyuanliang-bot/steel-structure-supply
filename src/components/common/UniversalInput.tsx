"use client";

import React from "react";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";

type Props = {
  productType: string;
  ruleType: string;
  condition: string;
  setCondition: (value: string) => void;
};

/**
 * 🔥 UniversalInput
 * 根据 productCatalog 自动渲染厚度 / 宽度 / 材质 / 自定义输入
 */
export default function UniversalInput({ productType, ruleType, condition, setCondition }: Props) {
  const product = PRODUCT_CATALOG.find((p) => p.code === productType);

  if (!product) {
    return (
      <input
        className="border rounded-lg px-2 py-1.5 text-xs"
        placeholder="条件"
        value={condition}
        onChange={(e) => setCondition(e.target.value)}
      />
    );
  }

  /* -------- 厚度规则 -------- */
  if (ruleType === "thickness" && product.thicknessList) {
    return (
      <select
        className="border rounded-lg px-2 py-1.5 text-xs"
        value={condition}
        onChange={(e) => setCondition(e.target.value)}
      >
        <option value="">选择厚度</option>
        {product.thicknessList.map((t) => (
          <option key={t} value={t}>
            {t} mm
          </option>
        ))}
      </select>
    );
  }

  /* -------- 宽度规则 -------- */
  if (ruleType === "width" && product.widthList) {
    return (
      <select
        className="border rounded-lg px-2 py-1.5 text-xs"
        value={condition}
        onChange={(e) => setCondition(e.target.value)}
      >
        <option value="">选择宽度</option>
        {product.widthList.map((w) => (
          <option key={w} value={String(w)}>
            ≤ {w}
          </option>
        ))}
      </select>
    );
  }

  /* -------- 材质规则 -------- */
  if (ruleType === "material" && product.materialList) {
    return (
      <select
        className="border rounded-lg px-2 py-1.5 text-xs"
        value={condition}
        onChange={(e) => setCondition(e.target.value)}
      >
        <option value="">选择材质</option>
        {product.materialList.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
    );
  }

  /* -------- 通用输入(默认) -------- */
  return (
    <input
      className="border rounded-lg px-2 py-1.5 text-xs"
      placeholder="请输入条件"
      value={condition}
      onChange={(e) => setCondition(e.target.value)}
    />
  );
}
