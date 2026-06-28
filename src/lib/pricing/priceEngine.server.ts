// src/lib/pricing/priceEngine.server.ts
// ⚠️ 重要：这里【不要】写 "use server"
// 这是纯 Server Engine，会被 API / Server Actions 共同调用

import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { filterPublishedSnapshots } from "@/lib/pricing/publishState";
import { calculateDistance, estimateFreightPerTon } from "@/lib/logistics";
import { getSpecVariants } from "@/utils/spec-helper";

// ============================================================
// 📦 类型定义
// ============================================================

export type SearchResult = {
  priceTax: number;
  warehouseName: string;
  factory: string;
  spec: string;
  updatedAt: string;
  isRecommended: boolean;
};

export type PriceResp = {
  ok: boolean;
  priceTaxIncluded?: number | null;
  priceNet?: number | null;
  unit?: string | null;
  updatedAt?: string | null;
  source?: string | null;
  matched?: unknown;
  message?: string;
};

// ============================================================
// 🛠️ 辅助解析工具（纯逻辑，不是 Server Action）
// ============================================================

export async function parseModel(modelRaw?: string | null): Promise<{
  width?: number;
  thickness?: number;
  side?: number;
}> {
  if (!modelRaw) return {};

  const raw = modelRaw.toLowerCase().replace(/×/g, "*").replace(/x/g, "*").replace(/\s+/g, "");

  const m3 = raw.match(/(\d+(?:\.\d+)?)\*(\d+(?:\.\d+)?)\*(\d+(?:\.\d+)?)/);
  if (m3) {
    return {
      side: Number(m3[1]),
      thickness: Number(m3[3]),
    };
  }

  const m2 = raw.match(/(\d+(?:\.\d+)?)\*(\d+(?:\.\d+)?)/);
  if (m2) {
    const a = Number(m2[1]);
    const b = Number(m2[2]);
    if (a < b && a <= 20) return { thickness: a, width: b };
    return { width: a, thickness: b };
  }

  return {};
}

export async function resolveCategory(code: string): Promise<string> {
  const c = (code || "").toLowerCase();

  if (c.includes("pipe") || c.includes("tube") || c.includes("fangguan")) {
    return "pipe";
  }

  if (
    c.includes("angle") ||
    c.includes("channel") ||
    c.includes("gongzi") ||
    c.includes("steel") ||
    c.includes("h_beam")
  ) {
    return "profile";
  }

  return "flat";
}

// ============================================================
// 🔧 内部工具
// ============================================================

type AnyRecord = Record<string, unknown>;

function toRecord(value: unknown): AnyRecord | null {
  return value && typeof value === "object" ? (value as AnyRecord) : null;
}

function toNumber(x: unknown): number {
  const n = typeof x === "number" ? x : Number(x);
  return Number.isFinite(n) ? n : 0;
}

// ============================================================
// 🚀 核心函数 A：多表快照智能推荐
// ============================================================

export async function getSmartRecommendation(
  productType: string,
  querySpec: string,
  userLat?: number,
  userLng?: number
): Promise<SearchResult[]> {
  const specVariants = getSpecVariants(querySpec);
  const candidates: Array<{
    priceTax: number;
    lat?: number | null;
    lng?: number | null;
    warehouse?: string | null;
    factory?: string | null;
    spec: string;
    updatedAt?: Date | string | null;
  }> = [];

  // 1️⃣ 管材快照
  const pipeSnapsAll = await prisma.pipeSnapshot.findMany({
    where: { productType },
    orderBy: { createdAt: "desc" },
    take: 5,
  });
  const pipeSnaps = await filterPublishedSnapshots(productType, pipeSnapsAll);

  pipeSnaps.forEach((snap) => {
    const snapRecord = toRecord(snap.snapshotJson);
    const rows = Array.isArray(snapRecord?.rows) ? snapRecord?.rows : [];
    rows.forEach((row) => {
      const rowRecord = toRecord(row) || {};
      if (specVariants.includes(String(rowRecord.spec || ""))) {
        candidates.push({
          priceTax: toNumber(rowRecord.priceTax || rowRecord.taxPrice),
          lat: snap.latitude,
          lng: snap.longitude,
          warehouse: snap.warehouseName,
          factory: snap.factory,
          spec: String(rowRecord.spec || ""),
          updatedAt: snap.createdAt,
        });
      }
    });
  });

  // 2️⃣ 型钢快照
  const steelSnapsAll = await prisma.steelSnapshot.findMany({
    where: { profileType: productType },
    orderBy: { createdAt: "desc" },
    take: 5,
  });
  const steelSnaps = await filterPublishedSnapshots(productType, steelSnapsAll);

  steelSnaps.forEach((snap) => {
    const snapRecord = toRecord(snap.snapshotJson);
    const rows = Array.isArray(snapRecord?.rows) ? snapRecord?.rows : [];
    rows.forEach((row) => {
      const rowRecord = toRecord(row) || {};
      if (specVariants.includes(String(rowRecord.spec || ""))) {
        candidates.push({
          priceTax: toNumber(rowRecord.priceTax || rowRecord.taxPrice),
          lat: snap.latitude,
          lng: snap.longitude,
          warehouse: snap.warehouseName,
          factory: snap.factory,
          spec: String(rowRecord.spec || ""),
          updatedAt: snap.createdAt,
        });
      }
    });
  });

  // 3️⃣ 带钢基础价矩阵
  const basePrices = await prisma.$queryRaw<
    Array<{
      basePrice: number;
      factory: string | null;
      warehouseName: string | null;
      latitude: number | null;
      longitude: number | null;
      updatedAt: Date;
      specJson: unknown;
    }>
  >(Prisma.sql`
    SELECT *
    FROM product_base_price
    WHERE productType = ${productType}
      AND is_published = 1
    ORDER BY updatedAt DESC
  `);

  basePrices.forEach((bp) => {
    const specs = Array.isArray(bp.specJson) ? bp.specJson : [];
    specs.forEach((s) => {
      const sRecord = toRecord(s) || {};
      const currentSpec = `${sRecord.width}*${sRecord.thickness}`;
      if (specVariants.includes(currentSpec)) {
        candidates.push({
          priceTax: toNumber(sRecord.costTaxIncluded || sRecord.priceTax),
          lat: bp.latitude,
          lng: bp.longitude,
          warehouse: bp.warehouseName,
          factory: bp.factory,
          spec: currentSpec,
          updatedAt: bp.updatedAt,
        });
      }
    });
  });

  if (candidates.length === 0) return [];

  // 4️⃣ 内部成本排序（含运费，不对前端展示）
  const processed = candidates.map((c) => {
    let internalScore = c.priceTax;

    if (userLat && userLng && c.lat && c.lng) {
      const dist = calculateDistance(userLat, userLng, c.lat, c.lng);
      internalScore += estimateFreightPerTon(dist);
    }

    return {
      priceTax: c.priceTax,
      warehouseName: c.warehouse || "默认仓",
      factory: c.factory || "厂家直发",
      spec: c.spec,
      updatedAt:
        c.updatedAt instanceof Date
          ? c.updatedAt.toISOString()
          : typeof c.updatedAt === "string"
            ? c.updatedAt
            : new Date().toISOString(),
      internalScore,
    };
  });

  return processed
    .sort((a, b) => a.internalScore - b.internalScore)
    .slice(0, 3)
    .map((item, index) => ({
      priceTax: item.priceTax,
      warehouseName: item.warehouseName,
      factory: item.factory,
      spec: item.spec,
      updatedAt: item.updatedAt,
      isRecommended: index === 0,
    }));
}

// ============================================================
// 🚀 核心函数 B：详情页单品查价
// ============================================================

export async function getProductPrice(input: {
  code: string;
  model?: string | null;
  material?: string | null;
}): Promise<PriceResp> {
  const { code, model, material } = input;

  const recommendations = await getSmartRecommendation(code, model || "");

  if (recommendations.length > 0) {
    const best = recommendations[0];
    return {
      ok: true,
      priceTaxIncluded: best.priceTax,
      unit: "吨",
      updatedAt: best.updatedAt,
      source: `智能匹配仓库: ${best.warehouseName}`,
      matched: { model, material },
    };
  }

  return {
    ok: true,
    priceTaxIncluded: null,
    message: "规格未命中矩阵，请咨询人工报价",
  };
}
/**
 * 供 Server Action 调用的统一入口
 */
export async function generatePrice(input: {
  productId: string;
  supplierId: string;
  quantity: number;
  needInvoice: boolean;
}) {
  // 逻辑：调用你现有的 getProductPrice 或 getSmartRecommendation
  const result = await getProductPrice({
    code: input.productId,
    // 这里可以根据业务逻辑补充 model 和 material
  });

  return {
    unitPrice: result.priceTaxIncluded || 0,
    totalPrice: (result.priceTaxIncluded || 0) * input.quantity,
    currency: "CNY",
    breakdown: {
      source: result.source,
      matched: result.matched,
      needInvoice: input.needInvoice,
    },
  };
}
