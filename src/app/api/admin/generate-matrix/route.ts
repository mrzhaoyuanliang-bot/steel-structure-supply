// /Users/zhaoyuanliang/www/gangxintong-frontend-server-2026-01-18 5/src/app/api/admin/generate-matrix/route.ts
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
import { computePriceByEngine } from "@/lib/pricing/priceEngine";
import { PriceRuleRow } from "@/lib/pricing/priceRuleTypes";
import { prisma } from "@/lib/prisma";
import { syncSpecIndexFromBasePrice } from "@/lib/pricing/syncSpecIndex";
import {
  rebuildFlatPricesForProduct,
  rebuildMarketBaseSnapshotsForDate,
} from "@/lib/pricing/basePricePublish";
import { publishNewsFromBasket } from "@/lib/newsBasketAutoNews";
import { SafeInput, safeToString } from "@/types/common";
import { Prisma } from "@prisma/client";

export const runtime = "nodejs";

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

function makeCurrentDaySnapshotAt() {
  const current = new Date();
  const y = current.getFullYear();
  const m = String(current.getMonth() + 1).padStart(2, "0");
  const d = String(current.getDate()).padStart(2, "0");
  return new Date(`${y}-${m}-${d}T18:00:00`);
}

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
  const list = Array.isArray(p?.materialList) ? p?.materialList : [];
  const m = list[0];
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
function fallbackSpecsFromCatalog(product: unknown) {
  const productRecord = asRecord(product);
  const list = Array.isArray(productRecord?.spec) ? productRecord?.spec : [];
  if (list.length === 0) return [];

  const materialList = Array.isArray(productRecord?.materialList)
    ? productRecord?.materialList
    : [];
  const materialDefault = materialList[0] || "Q235";

  return list
    .filter((x) => {
      const row = asRecord(x);
      return !!row?.size && !!row?.thickness;
    })
    .map((x) => {
      const row = asRecord(x) || {};
      const size = cleanStrOrNull(row.size as SafeInput);
      const thickness = cleanStrOrNull(row.thickness as SafeInput);
      const stripWidth = cleanNumOrNull(row.stripWidth as SafeInput);

      return {
        size,
        model: size,
        specification: size,
        thickness,
        material: materialDefault,
        ...(stripWidth != null ? { stripWidth, width: String(stripWidth) } : {}),
        ...(cleanNumOrNull(row.weight as SafeInput) != null ? { weight: Number(row.weight) } : {}),
      };
    });
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const bodyRecord = asRecord(body) || {};
    const { productType, basePriceId } = bodyRecord;
    const productTypeStr = String(productType || "").trim();
    const basePriceIdNum = Number(basePriceId);

    if (!productTypeStr || !Number.isFinite(basePriceIdNum)) {
      return NextResponse.json({ ok: false, error: "缺少参数" }, { status: 400 });
    }

    const product = PRODUCT_CATALOG.find((p) => p.code === productTypeStr);
    if (!product) {
      return NextResponse.json({ ok: false, error: "无效品类" }, { status: 400 });
    }

    const base = await prisma.productbaseprice.findUnique({
      where: { id: basePriceIdNum },
    });
    if (!base) {
      return NextResponse.json({ ok: false, error: "未找到基础价" }, { status: 404 });
    }

    const matrixModule = await loadMatrixModule(productTypeStr);
    if (!matrixModule || typeof matrixModule.generateSpecs !== "function") {
      return NextResponse.json({ ok: false, error: "模块缺失" }, { status: 500 });
    }

    let specList: unknown[] = [];
    try {
      specList = (matrixModule.generateSpecs(product) as unknown[]) || [];
    } catch (e) {
      specList = [];
      console.error(
        "❌ generateSpecs 执行异常：",
        productTypeStr,
        e instanceof Error ? e.message : e
      );
    }

    if ((!Array.isArray(specList) || specList.length === 0) && isCZ(productTypeStr)) {
      const fb = fallbackSpecsFromCatalog(product);
      if (fb.length > 0) specList = fb;
    }

    if (!Array.isArray(specList) || specList.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: `规格列表为空：${productTypeStr} 未生成任何规格（请检查 src/lib/matrix/${productTypeStr}.ts 是否从 productCatalog.spec as list 返回数据）`,
        },
        { status: 500 }
      );
    }

    // ✅ 按基础价格的工厂名称过滤规则，确保只匹配对应产品和来源的规则
    const factoryName = normalizeSourceName((base as { factory?: string }).factory);
    const rawRules: ProductPriceRuleRow[] = await prisma.productpricerule.findMany({
      where: {
        productType: productTypeStr,
        isActive: true,
        ...sourceWhereForQuery(factoryName),
      },
      orderBy: [{ ruleType: "asc" }, { condition: "asc" }],
    });
    const rules: PriceRuleRow[] = rawRules.map((r) => ({
      ...r,
      condition: r.condition || "",
      remark: r.remark || null,
    }));
    const defaultMaterial = getDefaultMaterial(productTypeStr);

    // ✅ 关键：basePrice 兼容 Decimal/string
    const basePriceNum =
      toNum(
        (base as { basePrice?: number; base_price?: number }).basePrice ??
          (base as { basePrice?: number; base_price?: number }).base_price
      ) || 0;

    const matrixRows = (specList || []).map((rawSpec) => {
      const spec = asRecord(rawSpec) || {};
      // -------------------------------------------------------------
      // A) ✅ 先"规格补全"
      // -------------------------------------------------------------
      let thicknessStr = cleanStrOrNull(spec.thickness as SafeInput);
      let widthStr = cleanStrOrNull(spec.width as SafeInput);
      const sizeStr = cleanStrOrNull(spec.size as SafeInput);

      // modelStr：型号（C/Z：80*40*20；带钢：通常是宽度/或由解析得出）
      let modelStr =
        cleanStrOrNull(spec.model as SafeInput) ||
        (sizeStr ? sizeStr : null) ||
        cleanStrOrNull(spec.spec as SafeInput) ||
        null;

      let materialStr = cleanStrOrNull(spec.material as SafeInput) || defaultMaterial;

      // ✅ C/Z 展开宽（mm）
      const stripWidthNum = cleanNumOrNull((spec.stripWidth as SafeInput) || null);

      // -------------------------------------------------------------
      // ✅ 带钢/卷类：自动解析 "厚*宽材质 / 宽*厚材质"
      // -------------------------------------------------------------
      if (!isCZ(productTypeStr) && isStripLike(productTypeStr)) {
        const candidate = cleanStrOrNull(spec.spec as SafeInput) || sizeStr || modelStr;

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
      const specDisplay = isCZ(productTypeStr)
        ? (cleanStrOrNull(spec.spec as SafeInput) || modelStr || sizeStr || "")
            .replace(/[×xX]/g, "*")
            .replace(/\s+/g, "")
        : (widthStr || modelStr || sizeStr || "").replace(/[×xX]/g, "*").replace(/\s+/g, "");

      const specFull =
        !isCZ(productTypeStr) && widthStr && thicknessStr
          ? `${widthStr}*${thicknessStr}`
          : isCZ(productTypeStr) && specDisplay && thicknessStr
            ? `${specDisplay}*${thicknessStr}`
            : null;

      const stripSpec =
        isCZ(productTypeStr) && stripWidthNum != null && thicknessStr
          ? `${stripWidthNum}*${thicknessStr}`
          : null;

      // -------------------------------------------------------------
      // ✅ widthForRule：C/Z 强制用展开宽；其它用 widthStr
      // -------------------------------------------------------------
      const widthForRule =
        isCZ(productTypeStr) && stripWidthNum != null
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
        ...spec,
        thickness: thicknessStr || spec.thickness,
        width: widthForRule || spec.width,
        material: materialStr,
        model: modelStr,
        specification: modelStr,
        spec: specDisplay || spec.spec,
        ...(specFull ? { specFull } : {}),
        ...(stripSpec ? { stripSpec } : {}),
        ...(stripWidthNum != null ? { stripWidth: stripWidthNum } : {}),
      };

      const priceResult = computePriceByEngine({
        productType: productTypeStr,
        spec: specForRules,
        base: {
          basePrice: basePriceNum,
          profitWithTax: toNum((base as { profitWithTax?: number }).profitWithTax) || 0,
          profitWithoutTax: toNum((base as { profitWithoutTax?: number }).profitWithoutTax) || 0,
          discountRate: toNum((base as { discountRate?: number }).discountRate) || 0.08,
          includeTax: (base as { includeTax?: boolean }).includeTax ?? true,
        },
        rules,
      });

      const {
        ruleAdd,
        hits,
        profitAdd,
        profitNoTaxAdd,
        taxRate,
        isInputTaxIncluded,
        rawTaxIncluded,
        rawNet,
        finalTaxIncluded,
        finalNet,
      } = priceResult;

      // DEBUG: Log pricing calculation
      console.log("DEBUG: basePriceNum =", basePriceNum);
      console.log("DEBUG: ruleAdd =", ruleAdd);
      console.log("DEBUG: profitAdd =", profitAdd);
      console.log("DEBUG: profitNoTaxAdd =", profitNoTaxAdd);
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

      if (isCZ(productTypeStr)) {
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

      const weightPerMeterNum = cleanNumOrNull((spec.weightPerMeter as SafeInput) || null);
      const weightPerPieceNum = cleanNumOrNull((spec.weightPerPiece as SafeInput) || null);
      const pieceLengthMNum = cleanNumOrNull(
        (spec.pieceLengthM as SafeInput) || (spec.pieceLength as SafeInput) || null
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
        totalAdjust: (toNum(ruleAdd) || 0) + (toNum(profitAdd) || 0),
        ruleHits: hits,

        basePrice: basePriceNum,
        ruleAdd,
        profitAdd,
        profitNoTaxAdd,
        taxRate,
        isInputTaxIncluded,
      };
    });

    // ✅ 写入 specJson（必须是对象结构，兼容 normalizeBaseMatrixRows）
    const specJson = {
      calculatedRows: matrixRows,
      meta: {
        productType: productTypeStr,
        basePriceId: basePriceIdNum,
        generatedAt: new Date().toISOString(),
        rulesCount: rules.length,
        formula: "complex_v2 + steelRound + stripWeight",
      },
    } as Prisma.InputJsonValue;

    await prisma.productbaseprice.update({
      where: { id: basePriceIdNum },
      data: {
        specJson,
        specGeneratedAt: new Date(),
      },
    });

    // ✅ 同步 spec_index（SpecIndex）
    let specIndexUpserts = 0;
    try {
      const base2 = await prisma.productbaseprice.findUnique({
        where: { id: basePriceIdNum },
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

      if (base2?.specJson) {
        const r = await syncSpecIndexFromBasePrice(
          base2 as { productType: string; updatedAt?: unknown; specJson?: unknown }
        );
        const rRecord = asRecord(r);
        specIndexUpserts = typeof rRecord?.upserts === "number" ? rRecord.upserts : 0;
      }
    } catch (e) {
      console.error("❌ 同步 spec_index 失败：", e instanceof Error ? e.message : e);
    }

    const syncWarnings: string[] = [];
    let flatPriceRows = 0;
    let marketSnapshotRows = 0;

    try {
      const flatResult = await rebuildFlatPricesForProduct(productTypeStr);
      flatPriceRows = flatResult.count;
    } catch (e) {
      const message = e instanceof Error ? e.message : "未知错误";
      console.error("❌ 矩阵生成后同步扁平表失败：", message);
      syncWarnings.push(`扁平表同步失败：${message}`);
    }

    try {
      const snapshotResult = await rebuildMarketBaseSnapshotsForDate(
        [productTypeStr],
        makeCurrentDaySnapshotAt()
      );
      marketSnapshotRows = snapshotResult.count;
    } catch (e) {
      const message = e instanceof Error ? e.message : "未知错误";
      console.error("❌ 矩阵生成后同步行情快照失败：", message);
      syncWarnings.push(`行情快照同步失败：${message}`);
    }

    setTimeout(() => {
      void publishNewsFromBasket({
        trigger: `generate_matrix:${productTypeStr}:${basePriceIdNum}`,
        targetProductType: productTypeStr,
      }).catch((err) => {
        console.error("❌ 矩阵生成后自动发布新闻失败:", err?.message || err);
      });
    }, 0);

    return NextResponse.json({
      ok: true,
      count: matrixRows.length,
      basePriceId: basePriceIdNum,
      productType: productTypeStr,
      specIndexUpserts,
      flatPriceRows,
      marketSnapshotRows,
      syncWarnings,
      msg: "✅ 矩阵生成成功（specJson=calculatedRows as any+meta）+ spec_index 已同步",
    });
  } catch (err) {
    console.error("❌ 矩阵生成错误：", err);
    const errorMessage = err instanceof Error ? err.message : "Server error";
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}
