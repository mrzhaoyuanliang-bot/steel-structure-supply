// src/lib/loading-order-format.ts

import { formatDateTimeInShanghai } from "@/lib/date";
import { resolveEffectivePackCountPerUnitText } from "@/lib/delivery-order-format";
import { calculateLoadingOrderItemWeight } from "@/lib/loading-order-weight";
import type { LoadingOrderDetail, LoadingOrderItemDetail } from "@/types/loading-order";

function formatNumber(value: number, digits: number) {
  return value.toLocaleString("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

export function formatLoadingOrderDateTime(value: string) {
  const formatted = formatDateTimeInShanghai(value);
  return formatted === "—" ? value : String(formatted).slice(0, 16);
}

export function buildLoadingOrderFactoryLine(factoryName: string) {
  return `装货地点：${String(factoryName || "").trim()}`;
}

export function resolveLoadingOrderPackCountText(item: LoadingOrderItemDetail) {
  return resolveEffectivePackCountPerUnitText(item.packCountPerUnit, item);
}

export function buildLoadingOrderQuantityText(item: LoadingOrderItemDetail) {
  if (item.quantityPiece != null && item.quantityPiece > 0) {
    return `装${formatNumber(item.quantityPiece, 0)}支`;
  }
  if (item.quantityTon != null && item.quantityTon > 0) {
    return `装${formatNumber(item.quantityTon, 3)}吨`;
  }
  if (item.quantityCase != null && item.quantityCase > 0) {
    return `装${formatNumber(item.quantityCase, 3)}件`;
  }
  return "装车数量未填写";
}

export function buildLoadingOrderWeightText(item: LoadingOrderItemDetail) {
  const lineWeightTon = item.lineWeightTon;
  const calculated = calculateLoadingOrderItemWeight(item);
  const plannedWeightTon = calculated.lineWeightTon;
  const hasManualSavedWeight =
    item.updatedAt !== item.createdAt ||
    plannedWeightTon == null ||
    lineWeightTon == null ||
    Math.abs(lineWeightTon - plannedWeightTon) > 0.0001;

  if (lineWeightTon != null && hasManualSavedWeight) {
    return `重量${formatNumber(lineWeightTon, 3)}吨`;
  }
  return "";
}

export function buildLoadingOrderItemLine(item: LoadingOrderItemDetail) {
  const name = String(item.productNameSnapshot || "").trim() || "未命名商品";
  const spec = String(item.specSnapshot || "").trim() || "—";
  const pack = resolveLoadingOrderPackCountText(item);
  const parts = [`${name}：${spec}`];
  if (pack) parts.push(pack);
  parts.push(buildLoadingOrderQuantityText(item));
  const weightText = buildLoadingOrderWeightText(item);
  if (weightText) parts.push(weightText);
  return parts.join("  ");
}

export function buildLoadingOrderCopyText(order: LoadingOrderDetail) {
  const plannedTotalWeightTon = order.items.reduce((sum, item) => {
    const calculated = calculateLoadingOrderItemWeight(item);
    return sum + (calculated.lineWeightTon || 0);
  }, 0);
  const resolvedTotalWeightTon =
    plannedTotalWeightTon > 0 ? Number(plannedTotalWeightTon.toFixed(3)) : null;

  const lines = [
    "天津市钢信通装车单",
    "",
    `装货厂家：${order.factoryName}`,
    `公司名称：${order.companyName || "—"}`,
    `提货人：${order.pickupPerson || "—"}`,
    `生成时间：${formatLoadingOrderDateTime(order.createdAt)}`,
    "",
  ];

  order.items.forEach((item, index) => {
    const name = String(item.productNameSnapshot || "").trim() || "未命名商品";
    const spec = String(item.specSnapshot || "").trim() || "—";
    const pack = resolveLoadingOrderPackCountText(item);
    lines.push(`${index + 1}. ${name} ${spec}`);

    const secondLineParts = [pack, buildLoadingOrderQuantityText(item)].filter(Boolean);

    lines.push(`   ${secondLineParts.join("，")}`);
    lines.push("");
  });

  lines.push("——————————");
  lines.push(`共${formatNumber(order.itemCount, 0)}项`);
  if (resolvedTotalWeightTon != null && resolvedTotalWeightTon > 0) {
    lines.push(`总重量：${formatNumber(resolvedTotalWeightTon, 3)}吨`);
  }
  lines.push(buildLoadingOrderFactoryLine(order.factoryName));
  return lines.join("\n");
}

export function buildLoadingOrderPreviewItem(item: LoadingOrderItemDetail) {
  return {
    quantityText: buildLoadingOrderQuantityText(item),
    weightText: buildLoadingOrderWeightText(item),
  };
}
