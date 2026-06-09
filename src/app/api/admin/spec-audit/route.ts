// src/app/api/admin/spec-audit/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import { applyPriceRules } from "@/lib/pricing/priceRules";
import { PriceRuleRow } from "@/lib/pricing/priceRuleTypes";

/**
 * ✅ Prisma 单例（避免 dev 下多实例造成连接暴涨）
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
const prisma = globalForPrisma.prisma || new PrismaClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export const runtime = "nodejs";

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

function toStr(v: unknown): string {
  return v ? String(v).trim() : "";
}

function normalizeSourceName(v: unknown): string | null {
  const s = toStr(v);
  return s ? s : null; // ✅ "" -> null
}

function sourceWhereForQuery(sourceNameParam: string | null) {
  // ✅ 通用：兼容老数据（NULL 或 空串）
  if (!sourceNameParam) {
    return { OR: [{ sourceName: null }, { sourceName: "" }] };
  }
  // ✅ 指定厂家：返回"厂家专属 + 通用"
  return {
    OR: [{ sourceName: sourceNameParam }, { sourceName: null }, { sourceName: "" }],
  };
}

function toNumberOrNull(v: unknown) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s) return null;
  const n = Number(s.endsWith(".") ? s.slice(0, -1) : s);
  return Number.isFinite(n) ? n : null;
}

function toNumberSafe(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function nearlyEqual(a: number, b: number, eps = 0.51) {
  return Math.abs(a - b) <= eps;
}

/**
 * 🛠️ 钢铁行业取整规则
 * 个位 < 3 舍去 (变成0)
 * 个位 >= 3 进位 (变成10)
 */
function steelRound(num: number): number {
  const integerPart = Math.floor(num);
  const unitDigit = integerPart % 10;
  const tenPart = Math.floor(integerPart / 10) * 10;
  if (unitDigit < 3) return tenPart;
  return tenPart + 10;
}

function isCZ(productType: string) {
  return productType === "c_steel" || productType === "z_steel";
}

/** 规则表对应 Prisma 结构 */
interface ProductPriceRuleRow {
  id: number;
  productType: string;
  ruleType: string;
  condition: string | null;
  adjustValue: number;
  remark: string | null;
  isActive: boolean;
  sourceType: string | null;
  sourceName: string | null;
  updatedAt: Date;
}

/**
 * ✅ 和 generate-matrix 对齐地取 base 参数
 * - basePrice: base.basePrice
 * - profitAdd: base.profitWithTax（含税利）
 * - profitNoTaxAdd: base.profitWithoutTax（不含税利）
 * - taxRate  : base.discountRate (你系统里就是拿它当 0.08 那个税点/下浮因子用)
 * - includeTax: base.includeTax
 */
function pickBaseParams(base: unknown) {
  const baseRecord = asRecord(base);
  const basePrice = toNumberSafe(baseRecord?.basePrice ?? 0, 0);
  const profitAdd = toNumberSafe(baseRecord?.profitWithTax ?? 0, 0);
  const profitNoTaxAdd = toNumberSafe(baseRecord?.profitWithoutTax ?? 0, 0);
  const taxRate = toNumberSafe(baseRecord?.discountRate ?? 0.08, 0.08);
  const includeTax = baseRecord?.includeTax ?? true;

  return { basePrice, profitAdd, profitNoTaxAdd, taxRate, includeTax };
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const bodyRecord = asRecord(body) || {};
    const { productType, basePriceId, rows } = bodyRecord;

    if (!productType || !Array.isArray(rows)) {
      return NextResponse.json({ ok: false, message: "参数不足" }, { status: 400 });
    }

    // ① 基础价：审计必须“对号入座”
    const base = basePriceId
      ? await prisma.productbaseprice.findUnique({ where: { id: Number(basePriceId) } })
      : await prisma.productbaseprice.findFirst({
          where: { productType: String(productType) },
          orderBy: { updatedAt: "desc" },
        });

    if (!base) {
      return NextResponse.json({ ok: false, message: "找不到基础价记录" }, { status: 404 });
    }

    const { basePrice, profitAdd, profitNoTaxAdd, taxRate, includeTax } = pickBaseParams(base);

    // ② 取规则（按产品和来源过滤）
    const factoryName = normalizeSourceName(base.factory);
    const rawRules: ProductPriceRuleRow[] = await prisma.productpricerule.findMany({
      where: {
        productType: String(productType),
        isActive: true,
        ...sourceWhereForQuery(factoryName),
      },
      orderBy: [{ ruleType: "asc" }, { condition: "asc" }],
    });

    const rules: PriceRuleRow[] = rawRules.map((r) => ({
      id: r.id,
      productType: r.productType,
      ruleType: r.ruleType,
      condition: (r.condition || "").toString(),
      adjustValue: r.adjustValue,
      remark: r.remark || null,
      isActive: r.isActive,
      sourceType: r.sourceType,
      sourceName: r.sourceName,
      updatedAt: r.updatedAt,
    }));

    // ✅ 与 generate-matrix 一致
    const SURCHARGE_RATE = 1.0033;

    // ③ 批量审计
    const results = rows.map((row: unknown, idx: number) => {
      const rowRecord = asRecord(row) || {};
      // -------------------------
      // A) 从快照行提取字段（对齐你 specJson 的结构）
      // -------------------------
      const thickness = rowRecord.thickness ?? null;

      // C/Z：你 specJson 里 width 是"展开宽字符串"，同时也有 stripWidth number
      const stripWidth = rowRecord.stripWidth ?? rowRecord.strip_width ?? null;
      const widthRaw = rowRecord.width ?? rowRecord.w ?? null;

      const material = rowRecord.material ?? rowRecord.m ?? null;

      // 型号字段（你 specJson 里通常是 specification / model）
      const specValue = rowRecord.spec;
      const model =
        rowRecord.model ||
        rowRecord.specification ||
        rowRecord.size ||
        (typeof specValue === "string" ? specValue.split("*")[0] : null) ||
        null;

      // 完整规格（含厚度）字段
      const specFull =
        (specValue as unknown) ||
        (model && thickness != null ? `${model}*${String(thickness)}` : model) ||
        null;

      // -------------------------
      // B) 组装给规则引擎的 spec（必须补齐）
      // - C/Z：width 强制用 stripWidth（展开宽）
      // -------------------------
      const tNum = toNumberOrNull(thickness);
      const stripWidthNum = toNumberOrNull(stripWidth);

      const widthForRule = isCZ(String(productType))
        ? stripWidthNum != null
          ? stripWidthNum
          : toNumberOrNull(widthRaw)
        : toNumberOrNull(widthRaw);

      const specForRules: unknown = {
        thickness: tNum,
        width: widthForRule != null ? String(widthForRule) : null, // 规则逻辑里 width 走字符串/数字都行，这里转字符串更稳
        material: material ? String(material).trim() : null,

        // ✅ 关键：model/specification/spec 都带上（model 规则才会命中）
        model: model ? String(model).trim() : null,
        specification: model ? String(model).trim() : null,
        size: model ? String(model).trim() : null,
        spec: specFull ? String(specFull).trim() : null,

        // ✅ C/Z 额外带 stripWidth
        stripWidth: stripWidthNum,
      };

      // -------------------------
      // C) 算规则加价（与 generate-matrix 一致的入参）
      // -------------------------
      const { total: ruleAdd, hits } = applyPriceRules(String(productType), specForRules, rules);

      // -------------------------
      // D) ✅ 与 generate-matrix 完全一致的售价口径
      // -------------------------
      let rawTaxIncluded = 0;
      let rawNet = 0;

      if (includeTax) {
        rawTaxIncluded = (basePrice + ruleAdd + profitAdd) * SURCHARGE_RATE;
        rawNet = (basePrice + ruleAdd) * (1 - taxRate) + profitNoTaxAdd;
      } else {
        rawTaxIncluded = (basePrice + ruleAdd + profitAdd) / (1 - taxRate);
        rawNet = basePrice + ruleAdd + profitNoTaxAdd;
      }

      const expectedTax = steelRound(rawTaxIncluded);
      const expectedNet = steelRound(rawNet);

      // -------------------------
      // E) 取快照行里存的值（已经 steelRound 过）
      // -------------------------
      const snapshotTax = toNumberSafe(
        rowRecord.costTaxIncluded ||
          rowRecord.taxPrice ||
          rowRecord.costTax ||
          rowRecord.priceTax ||
          0,
        0
      );
      const snapshotNet = toNumberSafe(
        rowRecord.costNet || rowRecord.netPrice || rowRecord.priceNet || 0,
        0
      );

      const passTax = nearlyEqual(expectedTax, snapshotTax, 0.51);
      const passNet = nearlyEqual(expectedNet, snapshotNet, 0.51);

      return {
        idx,
        pass: passTax && passNet,

        expected: {
          basePrice,
          ruleAdd,
          profitAdd,
          profitNoTaxAdd,
          taxRate,
          includeTax,
          tax: expectedTax,
          net: expectedNet,
          hits,
          _raw: {
            tax: Number(rawTaxIncluded.toFixed(2)),
            net: Number(rawNet.toFixed(2)),
          },
        },

        snapshot: {
          tax: snapshotTax,
          net: snapshotNet,
          ruleAdd: toNumberSafe(rowRecord.ruleAdd || 0, 0),
          profitAdd: toNumberSafe(rowRecord.profitAdd || 0, 0),
          ruleHits: rowRecord.ruleHits || [],
        },

        diff: {
          tax: Number((snapshotTax - expectedTax).toFixed(2)),
          net: Number((snapshotNet - expectedNet).toFixed(2)),
        },

        debugSpec: {
          thickness: (specForRules as { thickness?: unknown })?.thickness,
          width: (specForRules as { width?: unknown })?.width,
          stripWidth: (specForRules as { stripWidth?: unknown })?.stripWidth,
          model: (specForRules as { model?: unknown })?.model,
          spec: (specForRules as { spec?: unknown })?.spec,
          material: (specForRules as { material?: unknown })?.material,
        },
      };
    });

    return NextResponse.json({
      ok: true,
      meta: {
        productType: String(productType),
        basePriceId: base.id,
        basePrice,
        profitAdd,
        profitNoTaxAdd,
        taxRate,
        includeTax,
        rulesCount: rules.length,
        formula: includeTax
          ? "(base+rule+profitWithTax)*1.0033 => steelRound; net=(base+rule)*(1-taxRate)+profitWithoutTax => steelRound"
          : "(base+rule+profitWithTax)/(1-taxRate) => steelRound; net=base+rule+profitWithoutTax => steelRound",
      },
      results,
    });
  } catch (err) {
    console.error("❌ spec-audit 错误：", err);
    return NextResponse.json(
      { ok: false, message: err instanceof Error ? err.message : "server error" },
      { status: 500 }
    );
  }
}
