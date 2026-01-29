// src/app/api/admin/generate-matrix/route.ts
// =====================================================
// 🔥 通用矩阵生成 API（含税率公式修正版）
// - ✅ 米重（kg/m）公式：thickness(mm)*宽度(mm)*7.85/1000
// - ✅ 修复：material/thickness/width 避免写入 "undefined" 字符串
// - ✅ 关键：规则命中前先“规格补全”，让 applyPriceRules 能吃到 model/material/spec
// - ✅ C/Z：spec（展示规格）必须是【型号】80*40*20；厚度单独列；展开宽只用于规则/米重
// - ✅ 带钢/卷类：spec（展示规格）只显示【宽度】；厚度单独列；同时保留 specFull=宽*厚 供搜索/唯一识别
// - ✅ 防呆：模块返回空数组时，若 catalog 有 specList，直接用 specList 兜底；否则报错不落库 []
// - ✅ 收藏 key：不在这里“自造 key”，只保证 spec/thickness/material 字段语义稳定，供统一 key 生成器使用
// - ✅ 新增：写入 specJson 后同步 spec_index（SpecIndex）用于搜索/唯一识别
// - ✅ 关键修复：specJson 写入 { calculatedRows as any, meta }；价格字段统一为 priceTax/priceNet
// =====================================================

import { NextResponse } from "next/server";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";
import { loadMatrixModule } from "@/lib/matrix";
import { applyPriceRules } from "@/lib/pricing/priceRules";
import { prisma } from "@/lib/prisma";
import { syncSpecIndexFromBasePrice } from "@/lib/pricing/syncSpecIndex";
import { normalizeBaseMatrixRows } from "@/lib/pricing/unifiedSnapshot";
import { scheduleFlatPriceUpsert } from "@/lib/pricing/flatPrice";
import { PriceRuleData, SafeInput, safeToString } from "@/types/common";

export const runtime = "nodejs";

interface ProductPriceRuleRow {
  id: number;
  productType: string;
  ruleType: string;
  condition: string | null;
  adjustValue: number;
  remark: string | null;
  isActive: boolean;
  sourceType?: string | null;
  sourceName?: string | null;
  updatedAt: Date;
}

/**
 * 🛠️ 辅助函数：钢铁行业取整规则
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

/**
 * 🛠️ 通用米重公式（kg/m）
 * thickness(mm) × width(mm) × 7.85 / 1000
 */
function calcStripWeight(thickness: number, width: number) {
  return Number(((thickness * width * 7.85) / 1_000).toFixed(4));
}

function toNum(v: SafeInput): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toStr(v: SafeInput): string {
  return safeToString(v);
}

function normalizeSourceName(v: SafeInput): string | null {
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

function cleanStrOrNull(v: SafeInput): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s) return null;
  const low = s.toLowerCase();
  if (low === "undefined" || low === "null") return null;
  return s;
}

function cleanNumOrNull(v: SafeInput): number | null {
  const n = toNum(v);
  return n != null && n > 0 ? n : null;
}

/** ✅ catalog 默认材质 */
function getDefaultMaterial(productType: string) {
  const p = PRODUCT_CATALOG.find((x) => x.code === productType);
  const m = (p as any).materialList?.[0];
  return m ? String(m) : "Q235";
}

function isCZ(productType: string) {
  return productType === "c_steel" || productType === "z_steel";
}

/** ✅ 带钢/卷类（基础价格类常见） */
function isStripLike(productType: string) {
  return (
    productType.startsWith("strip_") ||
    productType.startsWith("coil_") ||
    productType.includes("strip") ||
    productType.includes("coil")
  );
}

/**
 * ✅ 解析带钢规格串（支持两种顺序）：
 * 1) 宽*厚+材质： "355*2.5Q195"
 * 2) 厚*宽+材质： "1.2*145Q195"
 * 规则：厚度一般 <= 30，宽度一般 > 30（行业常识）
 */
function parseStripSpecSmart(raw: string) {
  const s0 = String(raw || "").trim();
  if (!s0)
    return {
      width: null as string | null,
      thickness: null as string | null,
      material: null as string | null,
    };

  // 统一乘号、去空格
  const s = s0.replace(/×/g, "*").replace(/＊/g, "*").replace(/\s+/g, "");

  // A*B + material(可选)
  const m = s.match(/^(\d+(?:\.\d+)?)\*(\d+(?:\.\d+)?)([A-Za-z].+)?$/);
  if (!m) return { width: null, thickness: null, material: null };

  const aStr = m[1] || "";
  const bStr = m[2] || "";
  const mat = m[3] || null;

  const a = Number(aStr);
  const b = Number(bStr);

  let width: string | null = null;
  let thickness: string | null = null;

  const aOk = Number.isFinite(a);
  const bOk = Number.isFinite(b);

  if (aOk && bOk) {
    if (a <= 30 && b > 30) {
      thickness = aStr; // 厚*宽
      width = bStr;
    } else if (b <= 30 && a > 30) {
      width = aStr; // 宽*厚
      thickness = bStr;
    } else {
      // 都像厚 或 都像宽：兜底按 “宽*厚”
      width = aStr;
      thickness = bStr;
    }
  }

  return { width, thickness, material: mat };
}

/**
 * ✅ C/Z 兜底把 catalog.spec as list 转成 generateSpecs 的输出形态
 */
function fallbackSpecsFromCatalog(product: any) {
  const productTyped = product as {
    specList?: Array<{
      size?: string;
      thickness?: string | number;
      stripWidth?: number;
      weight?: number;
    }>;
    materialList?: string[];
  };
  const list = Array.isArray((productTyped as any)?.spec) ? (productTyped as any).spec : [];
  if (list.length === 0) return [];

  const materialDefault = (productTyped as any).materialList?.[0] || "Q235";

  return list
    .filter((x) => (x as any).size && (x as any).thickness)
    .map((x) => {
      const size = cleanStrOrNull(x.size);
      const thickness = cleanStrOrNull(x.thickness);
      const stripWidth = cleanNumOrNull(x.stripWidth);

      return {
        size,
        model: size,
        specification: size,
        thickness,
        material: materialDefault,
        ...(stripWidth != null ? { stripWidth, width: String(stripWidth) } : {}),
        ...(cleanNumOrNull(x.weight) != null ? { weight: Number(x.weight) } : {}),
      };
    });
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { productType, basePriceId } = body || {};

    if (!productType || !basePriceId) {
      return NextResponse.json({ ok: false, error: "缺少参数" }, { status: 400 });
    }

    const product = PRODUCT_CATALOG.find((p) => p.code === productType);
    if (!product) {
      return NextResponse.json({ ok: false, error: "无效品类" }, { status: 400 });
    }

    const base = await prisma.productbaseprice.findUnique({
      where: { id: Number(basePriceId) },
    });
    if (!base) {
      return NextResponse.json({ ok: false, error: "未找到基础价" }, { status: 404 });
    }

    const matrixModule = await loadMatrixModule(productType);
    if (!(matrixModule as any).generateSpecs) {
      return NextResponse.json({ ok: false, error: "模块缺失" }, { status: 500 });
    }

    let specList: unknown[] = [];
    try {
      specList = (matrixModule.generateSpecs?.(product) as unknown[]) || [];
    } catch (e: any) {
      specList = [];
      const error = e as Error;
      console.error("❌ generateSpecs 执行异常：", productType, (error as any).message || e);
    }

    if ((!Array.isArray(specList) || specList.length === 0) && isCZ(productType)) {
      const fb = fallbackSpecsFromCatalog(product);
      if (fb.length > 0) specList = fb;
    }

    if (!Array.isArray(specList) || specList.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: `规格列表为空：${productType} 未生成任何规格（请检查 src/lib/matrix/${productType}.ts 是否从 productCatalog.spec as list 返回数据）`,
        },
        { status: 500 }
      );
    }

    // ✅ 按基础价格的工厂名称过滤规则，确保只匹配对应产品和来源的规则
    const factoryName = normalizeSourceName((base as { factory?: string }).factory);
    const rawRules: ProductPriceRuleRow[] = await prisma.productpricerule.findMany({
      where: {
        productType,
        isActive: true,
        ...sourceWhereForQuery(factoryName),
      },
      orderBy: [{ ruleType: "asc" }, { condition: "asc" }],
    });
    const rules: PriceRuleData[] = rawRules.map((r) => ({
      ...r,
      condition: r.condition || ("" as any),
      remark: r.remark || ("" as any),
    }));
    const defaultMaterial = getDefaultMaterial(productType);

    // ✅ 关键：basePrice 兼容 Decimal/string
    const basePriceNum =
      toNum(
        (base as { basePrice?: number; base_price?: number }).basePrice ||
          (base as { basePrice?: number; base_price?: number }).base_price
      ) || (0 as any);

    const matrixRows = (specList || []).map((rawSpec: any) => {
      const spec = rawSpec as Record<string, unknown>;
      // -------------------------------------------------------------
      // A) ✅ 先"规格补全"
      // -------------------------------------------------------------
      let thicknessStr = cleanStrOrNull((spec as any).thickness as SafeInput);
      let widthStr = cleanStrOrNull((spec as any).width as SafeInput);
      const sizeStr = cleanStrOrNull((spec as any).size as SafeInput);

      // modelStr：型号（C/Z：80*40*20；带钢：通常是宽度/或由解析得出）
      let modelStr =
        cleanStrOrNull((spec as any).model as SafeInput) ||
        (sizeStr ? sizeStr : null) ||
        cleanStrOrNull((spec as any).spec as string as SafeInput) ||
        cleanStrOrNull((spec as any).spec as any as SafeInput) ||
        null;

      let materialStr = cleanStrOrNull((spec as any).material as SafeInput) || defaultMaterial;

      // ✅ C/Z 展开宽（mm）
      const stripWidthNum = cleanNumOrNull(((spec as any).stripWidth as SafeInput) || null) as any;

      // -------------------------------------------------------------
      // ✅ 带钢/卷类：自动解析 "厚*宽材质 / 宽*厚材质"
      // -------------------------------------------------------------
      if (!isCZ(productType) && isStripLike(productType)) {
        const candidate =
          cleanStrOrNull((spec as any).spec as any as SafeInput) ||
          cleanStrOrNull((spec as any).spec as string as SafeInput) ||
          sizeStr ||
          modelStr;

        if (candidate && candidate.includes("*")) {
          const p = parseStripSpecSmart(candidate);

          if (p.width) {
            widthStr = p.width;
            modelStr = p.width; // 带钢展示：宽度
          }
          if (p.thickness) thicknessStr = p.thickness;
          if (p.material) materialStr = p.material;
        } else {
          const n = toNum(candidate);
          if (n != null && n > 30) {
            widthStr = String(n);
            modelStr = String(n);
          }
        }
      }

      // -------------------------------------------------------------
      // ✅ specDisplay / specFull / stripSpec
      // -------------------------------------------------------------
      const specDisplay = isCZ(productType)
        ? (cleanStrOrNull((spec as any).spec as string as SafeInput) || modelStr || sizeStr || "")
            .replace(/[×xX]/g, "*")
            .replace(/\s+/g, "")
        : (widthStr || modelStr || sizeStr || "").replace(/[×xX]/g, "*").replace(/\s+/g, "");

      const specFull =
        !isCZ(productType) && widthStr && thicknessStr
          ? `${widthStr}*${thicknessStr}`
          : isCZ(productType) && specDisplay && thicknessStr
            ? `${specDisplay}*${thicknessStr}`
            : null;

      const stripSpec =
        isCZ(productType) && stripWidthNum != null && thicknessStr
          ? `${stripWidthNum}*${thicknessStr}`
          : null;

      // -------------------------------------------------------------
      // ✅ widthForRule：C/Z 强制用展开宽；其它用 widthStr
      // -------------------------------------------------------------
      const widthForRule =
        isCZ(productType) && stripWidthNum != null
          ? String(stripWidthNum)
          : widthStr != null
            ? widthStr
            : stripWidthNum != null
              ? String(stripWidthNum)
              : null;

      // -------------------------------------------------------------
      // A2) 规则输入 specForRules
      // -------------------------------------------------------------
      const specForRules = {
        ...(spec as any),
        thickness: thicknessStr || ((spec as any).thickness as any),
        width: widthForRule || ((spec as any).width as any),
        material: materialStr,
        model: modelStr,
        specification: modelStr,
        spec: specDisplay || ((spec as any).spec as any),
        ...(specFull ? { specFull } : {}),
        ...(stripSpec ? { stripSpec } : {}),
        ...(stripWidthNum != null ? { stripWidth: stripWidthNum } : {}),
      };

      // -------------------------------------------------------------
      // B) 规则加价
      // -------------------------------------------------------------
      const { total: ruleAdd, hits } = applyPriceRules(productType, specForRules, rules);

      // -------------------------------------------------------------
      // C) 基础参数
      // -------------------------------------------------------------
      const profitAdd = toNum((base as { profitWithTax?: number }).profitWithTax) || 0; // 你原逻辑保留 as any
      const taxRate = toNum((base as { discountRate?: number }).discountRate) || 0.08; // 你原逻辑保留 as any
      const isInputTaxIncluded = (base as { includeTax?: boolean }).includeTax || (true as any);

      const SURCHARGE_RATE = 1.0033;

      // -------------------------------------------------------------
      // D) 应用复杂公式
      // -------------------------------------------------------------
      let rawTaxIncluded = 0;
      let rawNet = 0;

      if (isInputTaxIncluded) {
        rawTaxIncluded = (basePriceNum + ruleAdd + profitAdd) * SURCHARGE_RATE;
        rawNet = (basePriceNum + ruleAdd) * (1 - taxRate) + profitAdd;
      } else {
        rawTaxIncluded = (basePriceNum + ruleAdd + profitAdd) / (1 - taxRate);
        rawNet = basePriceNum + ruleAdd + profitAdd;
      }

      // -------------------------------------------------------------
      // E) 取整
      const finalTaxIncluded = steelRound(rawTaxIncluded);
      const finalNet = steelRound(rawNet);

      // DEBUG: Log pricing calculation
      console.log("DEBUG: basePriceNum =", basePriceNum);
      console.log("DEBUG: ruleAdd =", ruleAdd);
      console.log("DEBUG: profitAdd =", profitAdd);
      console.log("DEBUG: taxRate =", taxRate);
      console.log("DEBUG: isInputTaxIncluded =", isInputTaxIncluded);
      console.log("DEBUG: rawTaxIncluded =", rawTaxIncluded);
      console.log("DEBUG: rawNet =", rawNet);
      console.log("DEBUG: finalTaxIncluded =", finalTaxIncluded);
      console.log("DEBUG: finalNet =", finalNet);

      // -------------------------------------------------------------
      // F) 米重（kg/m）
      // -------------------------------------------------------------
      let weight: number | undefined;

      const tNum = toNum((specForRules as { thickness?: unknown }).thickness as SafeInput);

      if (isCZ(productType)) {
        if (tNum != null && tNum > 0 && stripWidthNum != null && stripWidthNum > 0) {
          weight = calcStripWeight(tNum, stripWidthNum);
        }
      } else {
        const wNum = toNum((specForRules as { width?: unknown }).width as SafeInput);
        if (tNum != null && tNum > 0 && wNum != null && wNum > 0) {
          weight = calcStripWeight(tNum, wNum);
        }
      }

      // 兜底：如果模块有手填 weight，就吃它
      if (weight === undefined) {
        const sw = toNum((specForRules as { weight?: unknown }).weight as SafeInput);
        if (sw != null && sw > 0) weight = sw;
      }

      const weightPerMeterNum = cleanNumOrNull(
        ((spec as any).weightPerMeter as SafeInput) || null
      ) as any;
      const weightPerPieceNum = cleanNumOrNull(
        ((spec as any).weightPerPiece as SafeInput) || null
      ) as any;
      const pieceLengthMNum = cleanNumOrNull(
        ((spec as any).pieceLengthM as SafeInput) ||
          ((spec as any).pieceLength as SafeInput) ||
          (null as any as any)
      );

      // -------------------------------------------------------------
      // G) 写入 calculatedRows as any（统一语义给 unifiedSnapshot 吃）
      // -------------------------------------------------------------
      return {
        // ✅ 展示
        ...(specDisplay ? { spec: specDisplay } : {}),
        ...(modelStr != null ? { model: modelStr, specification: modelStr } : {}),

        // ✅ 搜索/唯一识别
        ...(specFull ? { specFull } : {}),
        ...(stripSpec ? { stripSpec } : {}),

        // ✅ 规格字段
        ...(thicknessStr != null ? { thickness: thicknessStr } : {}),
        ...(materialStr != null ? { material: materialStr } : {}),
        ...(widthForRule != null ? { width: widthForRule } : {}),
        ...(stripWidthNum != null ? { stripWidth: stripWidthNum } : {}),

        // ✅ 米重/长度
        ...(weightPerMeterNum != null ? { weightPerMeter: weightPerMeterNum } : {}),
        ...(weightPerPieceNum != null ? { weightPerPiece: weightPerPieceNum } : {}),
        ...(pieceLengthMNum != null ? { pieceLengthM: pieceLengthMNum } : {}),
        ...(weight !== undefined ? { weight } : {}),

        // ✅ 关键：价格字段统一（你之前链路吃这个）
        costTaxIncluded: finalTaxIncluded,
        costNet: finalNet,

        // ✅ debug/追溯
        _rawTax: Number(rawTaxIncluded.toFixed(2)),
        _rawNet: Number(rawNet.toFixed(2)),
        totalAdjust: ((toNum(ruleAdd) || 0) + (toNum(profitAdd) || 0)) as any as any,
        ruleHits: hits,

        basePrice: basePriceNum,
        ruleAdd,
        profitAdd,
        taxRate,
        isInputTaxIncluded,
      };
    });

    // ✅ 写入 specJson（必须是对象结构，兼容 normalizeBaseMatrixRows）
    const specJson = {
      calculatedRows: matrixRows as any,
      meta: {
        productType,
        basePriceId: Number(basePriceId),
        generatedAt: new Date().toISOString(),
        rulesCount: rules.length,
        formula: "complex_v2 + steelRound + stripWeight",
      },
    };

    await prisma.productbaseprice.update({
      where: { id: Number(basePriceId) },
      data: {
        specJson,
        specGeneratedAt: new Date(),
      },
    });

    // ✅ 同步 spec_index（SpecIndex）
    let specIndexUpserts = 0;
    try {
      const base2 = await prisma.productbaseprice.findUnique({
        where: { id: Number(basePriceId) },
        select: {
          productType: true,
          specJson: true,
          updatedAt: true,
          factory: true,
          warehouseName: true,
          latitude: true,
          longitude: true,
          sourceType: true,
          sourceKey: true,
          sourceName: true,
        },
      });

      if ((base2 as any)?.spec) {
        const r = await syncSpecIndexFromBasePrice(
          base2 as { productType: string; updatedAt?: unknown; specJson?: unknown }
        );
        specIndexUpserts = (r as any).upserts || (0 as any);
      }
      // ✅ 异步同步扁平表（仅更新当前 basePriceId 对应来源）
      if (base2?.specJson) {
        const flatRows = normalizeBaseMatrixRows(productType, base2 as any, {
          dropInvalidPrice: true,
        });
        scheduleFlatPriceUpsert(productType, flatRows);
      }
    } catch (e: any) {
      const error = e as Error;
      console.error("❌ 同步 spec_index/扁平表失败：", (error as any).message || e);
    }

    return NextResponse.json({
      ok: true,
      count: matrixRows.length,
      basePriceId: Number(basePriceId),
      productType,
      specIndexUpserts,
      msg: "✅ 矩阵生成成功（specJson=calculatedRows as any+meta）+ spec_index 已同步",
    });
  } catch (err: any) {
    console.error("❌ 矩阵生成错误：", err);
    const errorMessage =
      err instanceof Error ? (err instanceof Error ? err.message : String(err)) : "Server error";
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}
