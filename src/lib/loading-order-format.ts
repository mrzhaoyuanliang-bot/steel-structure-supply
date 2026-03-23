// src/lib/loading-order-format.ts

import { calculateLoadingOrderItemWeight } from "@/lib/loading-order-weight";
import type { LoadingOrderDetail, LoadingOrderItemDetail } from "@/types/loading-order";

function formatNumber(value: number, digits: number) {
  return value.toLocaleString("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

export function formatLoadingOrderDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (num: number) => String(num).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function buildLoadingOrderFactoryLine(factoryName: string) {
  return `装货地点：${String(factoryName || "").trim()}`;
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
  if (lineWeightTon != null) {
    return `重量${formatNumber(lineWeightTon, 3)}吨`;
  }
  return "重量待补充";
}

export function buildLoadingOrderItemLine(item: LoadingOrderItemDetail) {
  const name = String(item.productNameSnapshot || "").trim() || "未命名商品";
  const spec = String(item.specSnapshot || "").trim() || "—";
  const pack = String(item.packCountPerUnit || "").trim();
  const parts = [`${name}：${spec}`];
  if (pack) parts.push(pack);
  parts.push(buildLoadingOrderQuantityText(item));
  parts.push(buildLoadingOrderWeightText(item));
  return parts.join("  ");
}

export function buildLoadingOrderCopyText(order: LoadingOrderDetail) {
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
    lines.push(`${index + 1}. ${name} ${spec}`);

    const secondLineParts = [
      String(item.packCountPerUnit || "").trim(),
      buildLoadingOrderQuantityText(item),
      buildLoadingOrderWeightText(item),
    ].filter(Boolean);

    lines.push(`   ${secondLineParts.join("，")}`);
    lines.push("");
  });

  lines.push("——————————");
  lines.push(`共${formatNumber(order.itemCount, 0)}项`);
  if (order.totalWeightTon != null && order.totalWeightTon > 0) {
    lines.push(`总重量：${formatNumber(order.totalWeightTon, 3)}吨`);
  }
  lines.push(buildLoadingOrderFactoryLine(order.factoryName));
  return lines.join("\n");
}

export function buildLoadingOrderPreviewItem(item: LoadingOrderItemDetail) {
  const calculated = calculateLoadingOrderItemWeight(item);
  return {
    quantityText: buildLoadingOrderQuantityText(item),
    weightText:
      calculated.lineWeightKg != null || calculated.lineWeightTon != null
        ? buildLoadingOrderWeightText({
            ...item,
            lineWeightKg: calculated.lineWeightKg,
            lineWeightTon: calculated.lineWeightTon,
          })
        : buildLoadingOrderWeightText(item),
  };
}
