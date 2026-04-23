// src/lib/delivery-order-format.ts

import { formatDateTimeInShanghai } from "@/lib/date";
import {
  getMeasurementMode,
  isCaseAndWeightMode,
  isPieceSplitMode,
  isWeightOnlyMode,
} from "@/lib/measurement-mode";
import { isPipeType, isProfileType } from "@/lib/steelWeight";
import type { DeliveryOrderDetail, DeliveryOrderItemDetail } from "@/types/delivery-order";

function formatNumber(value: number, digits: number) {
  return value.toLocaleString("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

export function formatWeightTon(value?: number | null) {
  const ton = toPositiveNumber(value);
  return ton != null ? `${formatNumber(ton, 3)} 吨` : "重量待确认";
}

export function formatDeliveryOrderDateTime(value: string) {
  const formatted = formatDateTimeInShanghai(value);
  return formatted === "—" ? value : String(formatted).slice(0, 16);
}

function toPositiveNumber(value: unknown) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function toPositiveInt(value: unknown) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const next = Math.floor(num);
  return next > 0 ? next : null;
}

export function parsePackCountPerUnit(text?: string | null) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const match = raw.match(/(\d+)\s*支\s*\/\s*件/);
  if (!match) return null;
  const count = Number(match[1]);
  return Number.isInteger(count) && count > 0 ? count : null;
}

export function formatPackCountPerUnit(count?: number | null) {
  const value = toPositiveInt(count);
  return value != null ? `${value}支/件` : null;
}

function isCOrZProfile(input?: {
  measurementMode?: string | null;
  productType?: string | null;
  productName?: string | null;
}) {
  const productType = String(input?.productType || "")
    .trim()
    .toLowerCase();
  const productName = String(input?.productName || "")
    .trim()
    .toLowerCase();
  return (
    productType === "c_steel" ||
    productType === "z_steel" ||
    productName.includes("c型钢") ||
    productName.includes("z型钢")
  );
}

function isPipeLike(input?: {
  measurementMode?: string | null;
  productType?: string | null;
  productName?: string | null;
}) {
  const productType = String(input?.productType || "")
    .trim()
    .toLowerCase();
  const productName = String(input?.productName || "").trim();
  return isPipeType(productType) || productType.includes("pipe") || productName.includes("管");
}

function isProfileLike(input?: {
  measurementMode?: string | null;
  productType?: string | null;
  productName?: string | null;
}) {
  const productType = String(input?.productType || "")
    .trim()
    .toLowerCase();
  const productName = String(input?.productName || "").trim();
  return (
    (!isCOrZProfile(input) && isProfileType(productType)) ||
    productName.includes("角钢") ||
    productName.includes("槽钢") ||
    productName.includes("工字钢") ||
    productName.includes("H型钢")
  );
}

export function resolveCaseQuantityUnit(input?: {
  measurementMode?: string | null;
  productType?: string | null;
  productName?: string | null;
}) {
  return isCaseAndWeightMode(input) && !isCOrZProfile(input) ? "卷" : "件";
}

export function resolvePackCountPerUnitSuffix(input?: {
  measurementMode?: string | null;
  productType?: string | null;
  productName?: string | null;
}) {
  if (isPieceSplitMode(input)) return "支/件";
  if (isCaseAndWeightMode(input) && !isCOrZProfile(input)) return "卷";
  return "";
}

export function resolveDefaultPackCountPerUnitText(input?: {
  measurementMode?: string | null;
  productType?: string | null;
  productName?: string | null;
}) {
  if (!isPieceSplitMode(input)) return "";
  if (isPipeLike(input)) return "100支/件";
  if (isProfileLike(input)) return "50支/件";
  return "";
}

export function normalizePackCountPerUnitText(
  value?: string | number | null,
  input?: {
    measurementMode?: string | null;
    productType?: string | null;
    productName?: string | null;
  }
) {
  const text = String(value ?? "").trim();
  if (!text) return "";

  const suffix = resolvePackCountPerUnitSuffix(input);
  if (!suffix) return text;

  const matched = text.match(/^(\d+(?:\.\d+)?)\s*(支\s*\/\s*件|件|卷)?$/);
  if (!matched) return text;
  return `${matched[1]}${suffix}`;
}

export function resolveEffectivePackCountPerUnitText(
  value?: string | number | null,
  input?: {
    measurementMode?: string | null;
    productType?: string | null;
    productName?: string | null;
  }
) {
  const normalized = normalizePackCountPerUnitText(value, input);
  if (normalized) return normalized;
  return resolveDefaultPackCountPerUnitText(input);
}

export function splitPieceToCaseAndPiece(totalPiece?: number | null, packCount?: number | null) {
  const piece = toPositiveInt(totalPiece);
  const pack = toPositiveInt(packCount);
  if (piece == null || pack == null) {
    return {
      caseCount: 0,
      remainPiece: piece || 0,
    };
  }

  return {
    caseCount: Math.floor(piece / pack),
    remainPiece: piece % pack,
  };
}

export function formatShipmentQuantity(params: {
  measurementMode?: string | null;
  productType?: string | null;
  productName?: string | null;
  packCountPerUnit?: string | null;
  quantityPiece?: number | null;
  quantityCase?: number | null;
  quantityTon?: number | null;
  showTotalPiece?: boolean;
}) {
  const modeInput = {
    measurementMode: params.measurementMode,
    productType: params.productType,
    productName: params.productName,
  };
  const packText = String(params.packCountPerUnit || "").trim();
  const totalPiece = toPositiveInt(params.quantityPiece);
  const quantityTon = toPositiveNumber(params.quantityTon);
  const quantityCase = toPositiveNumber(params.quantityCase);
  const packCount = parsePackCountPerUnit(packText);

  if (isCaseAndWeightMode(modeInput)) {
    if (quantityCase != null) {
      return `${formatNumber(quantityCase, 3)}${resolveCaseQuantityUnit(modeInput)}`;
    }
    if (quantityTon != null) {
      return `重量 ${formatNumber(quantityTon, 3)} 吨`;
    }
    return "数量未填写";
  }

  if (isWeightOnlyMode(modeInput)) {
    if (quantityTon != null) {
      return `重量 ${formatNumber(quantityTon, 3)} 吨`;
    }
    return "数量未填写";
  }

  if (totalPiece != null) {
    const parts: string[] = [];
    if (packText) {
      parts.push(packText);
    }

    if (packCount != null) {
      const { caseCount, remainPiece } = splitPieceToCaseAndPiece(totalPiece, packCount);
      let quantityText = "";
      if (caseCount > 0 && remainPiece > 0) {
        quantityText = `${formatNumber(caseCount, 0)}件 + ${formatNumber(remainPiece, 0)}支`;
      } else if (caseCount > 0) {
        quantityText = `${formatNumber(caseCount, 0)}件`;
      } else if (remainPiece > 0) {
        quantityText = `${formatNumber(remainPiece, 0)}支`;
      }

      if (params.showTotalPiece && caseCount > 0) {
        quantityText = `${quantityText}（共${formatNumber(totalPiece, 0)}支）`;
      }

      parts.push(quantityText);
      return parts.join("，");
    }

    parts.push(`${formatNumber(totalPiece, 0)}支`);
    return parts.join("，");
  }

  if (quantityTon != null) {
    return `发${formatNumber(quantityTon, 3)}吨`;
  }

  if (quantityCase != null) {
    return `发${formatNumber(quantityCase, 3)}${resolveCaseQuantityUnit(modeInput)}`;
  }

  return "数量未填写";
}

export function buildDeliveryOrderQuantityText(item: DeliveryOrderItemDetail) {
  return formatShipmentQuantity({
    measurementMode: item.measurementMode,
    productType: item.productType,
    productName: item.productNameSnapshot,
    packCountPerUnit: item.packCountPerUnit,
    quantityPiece: item.quantityPiece,
    quantityCase: item.quantityCase,
    quantityTon: item.quantityTon,
    showTotalPiece: false,
  });
}

export function buildDeliveryOrderDetailedQuantityText(item: DeliveryOrderItemDetail) {
  return formatShipmentQuantity({
    measurementMode: item.measurementMode,
    productType: item.productType,
    productName: item.productNameSnapshot,
    packCountPerUnit: item.packCountPerUnit,
    quantityPiece: item.quantityPiece,
    quantityCase: item.quantityCase,
    quantityTon: item.quantityTon ?? item.lineWeightTon,
    showTotalPiece: true,
  });
}

export function buildDeliveryOrderWeightText(item: DeliveryOrderItemDetail) {
  return formatWeightTon(item.lineWeightTon);
}

export function formatShipmentLine(params: {
  measurementMode?: string | null;
  productType?: string | null;
  productName?: string | null;
  packCountPerUnit?: string | null;
  quantityPiece?: number | null;
  quantityCase?: number | null;
  quantityTon?: number | null;
  lineWeightTon?: number | null;
  showTotalPiece?: boolean;
}) {
  const mode = getMeasurementMode({
    measurementMode: params.measurementMode,
    productType: params.productType,
    productName: params.productName,
  });
  const quantityText = formatShipmentQuantity({
    measurementMode: params.measurementMode,
    productType: params.productType,
    productName: params.productName,
    packCountPerUnit: params.packCountPerUnit,
    quantityPiece: params.quantityPiece,
    quantityCase: params.quantityCase,
    quantityTon: params.quantityTon,
    showTotalPiece: params.showTotalPiece,
  });

  const weightTon = toPositiveNumber(params.lineWeightTon);
  if (weightTon != null) {
    const weightText = `重量 ${formatWeightTon(weightTon)}`;
    if (quantityText === weightText) {
      return weightText;
    }
    if (mode === "CASE_AND_WEIGHT" && quantityText !== "数量未填写") {
      return `${quantityText}，${weightText}`;
    }
    if (quantityText === "数量未填写") {
      return weightText;
    }
    return `${quantityText}，${weightText}`;
  }

  return quantityText;
}

export function buildDeliveryOrderItemLine(item: DeliveryOrderItemDetail) {
  const name = String(item.productNameSnapshot || "").trim() || "未命名商品";
  const spec = String(item.specSnapshot || "").trim() || "—";
  return `${name}：${spec}  ${formatShipmentLine({
    measurementMode: item.measurementMode,
    productType: item.productType,
    productName: item.productNameSnapshot,
    packCountPerUnit: item.packCountPerUnit,
    quantityPiece: item.quantityPiece,
    quantityCase: item.quantityCase,
    quantityTon: item.quantityTon ?? item.lineWeightTon,
    lineWeightTon: item.lineWeightTon,
    showTotalPiece: true,
  })}`;
}

export function buildDeliveryOrderCopyText(order: DeliveryOrderDetail) {
  const hasDriverName = Boolean(String(order.driverName || "").trim());
  const hasDriverPhone = Boolean(String(order.driverPhone || "").trim());
  const hasTruckPlate = Boolean(String(order.truckPlate || "").trim());
  const consigneeAddress = String(order.consigneeAddress || "").trim();

  const lines = [
    "天津市钢信通发货单",
    `单号：${order.deliveryNo}`,
    "",
    "发货信息",
    "--------------------------------",
    "发货单位：天津市钢信通",
    `发货时间：${formatDeliveryOrderDateTime(order.deliveryDate)}`,
    "",
    "收货信息",
    "--------------------------------",
    `收货人：${order.consigneeName}`,
    `收货电话：${order.consigneePhone}`,
  ];

  if (consigneeAddress) {
    lines.push(`收货地址：${consigneeAddress}`);
  }

  lines.push("");
  lines.push("运输信息");
  lines.push("--------------------------------");

  if (hasDriverName) {
    lines.push(`司机/车队：${String(order.driverName || "").trim()}`);
  }

  if (hasDriverPhone) {
    lines.push(`司机电话：${String(order.driverPhone || "").trim()}`);
  }

  if (hasTruckPlate) {
    lines.push(`车号：${String(order.truckPlate || "").trim()}`);
  }

  lines.push("");
  lines.push("--------------------------------");
  lines.push("");

  order.items.forEach((item, index) => {
    const name = String(item.productNameSnapshot || "").trim() || "未命名商品";
    const spec = String(item.specSnapshot || "").trim() || "—";
    const detailLine = formatShipmentLine({
      measurementMode: item.measurementMode,
      productType: item.productType,
      productName: item.productNameSnapshot,
      packCountPerUnit: item.packCountPerUnit,
      quantityPiece: item.quantityPiece,
      quantityCase: item.quantityCase,
      quantityTon: item.quantityTon ?? item.lineWeightTon,
      lineWeightTon: item.lineWeightTon,
      showTotalPiece: true,
    });

    lines.push(`${index + 1}. ${name} ${spec}`);
    lines.push(`   ${detailLine}`);
    lines.push("");
  });

  lines.push("--------------------------------");
  lines.push(`共${formatNumber(order.itemCount, 0)}项`);
  if (order.totalWeightTon != null && order.totalWeightTon > 0) {
    lines.push(`总重量：${formatWeightTon(order.totalWeightTon)}`);
  }
  return lines.join("\n");
}

export function calculateDeliveryOrderCopyCheck(order: DeliveryOrderDetail) {
  const totalWeightTon = order.items.reduce((sum, item) => sum + (item.lineWeightTon || 0), 0);
  const lines = [
    {
      itemCountMatches: order.itemCount === order.items.length,
      computedItemCount: order.items.length,
      storedItemCount: order.itemCount,
      computedTotalWeightTon: Math.round(totalWeightTon * 1000) / 1000,
      storedTotalWeightTon:
        order.totalWeightTon != null ? Math.round(order.totalWeightTon * 1000) / 1000 : null,
      totalWeightMatches:
        order.totalWeightTon != null &&
        Math.abs(Math.round(totalWeightTon * 1000) / 1000 - order.totalWeightTon) < 0.001,
    },
  ];
  return lines[0];
}
