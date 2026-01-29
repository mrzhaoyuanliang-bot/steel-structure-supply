// src/app/api/admin/spec-json/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PriceRuleRow } from "@/lib/pricing/priceRuleTypes";
import { computePriceByEngine, cleanStrOrNull, toNumberOrNull } from "@/lib/pricing/priceEngine";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";

export const runtime = "nodejs";

interface SpecItem {
  spec?: string | null;
  specification?: string | null;
  model?: string | null;
  thickness: string;
  width: string; // ✅ 对外仍叫 width（你前端兼容字段），但实际含义：型号/规格
  material: string;
  weight: number;
  costTaxIncluded: number;
  costNet: number;
  totalAdjust: number;
  ruleHits: unknown[];

  auditTaxIncluded?: number | null;
  auditDelta?: number | null;
  auditOk?: boolean;
  auditMsg?: string | null;
}

const PIPE_TYPES = [
  "pipe_gi",
  "square_pipe",
  "rect_pipe",
  "pipe_black",
  "pipe_welded",
  "pipe_gi_square",
  "spiral_weld_pipe",
];

const PROFILE_TYPES = ["angle_steel", "channel_steel", "i_beam", "h_beam", "flat_bar", "c_steel"];

const isPipeType = (type: string) => PIPE_TYPES.includes(type);
const isProfileType = (type: string) => PROFILE_TYPES.includes(type);

/** ✅ 把任意输入（code/中文label/alias）归一成 catalog code */
function normalizeProductType(input: any): string | null {
  const raw = (input ? input : "").toString().trim() as any;
  if (!raw) return null;

  const byCode = PRODUCT_CATALOG.find((p) => p.code === raw);
  if (byCode) return byCode.code;

  const byLabel = PRODUCT_CATALOG.find((p) => p.label === raw);
  if (byLabel) return byLabel.code;

  const byAlias = PRODUCT_CATALOG.find((p: any) => Array.isArray(p.alias) && p.alias.includes(raw));
  if (byAlias) return byAlias.code;

  return raw;
}

/** ✅ 规格字段归一：空串->null；数字字符串->number；其他字符串原样 */
function normalizeSpecValue(v: any) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s) return null;
  const n = toNumberOrNull(s);
  if (n !== null && n !== undefined) return n;
  return s;
}

function toStr(v: any): string {
  return v ? String(v).trim() : "";
}

function normalizeSourceName(v: any): string | null {
  const s = toStr(v);
  return s ? s : null;
}

function sourceWhereForQuery(sourceNameParam: string | null) {
  if (!sourceNameParam) {
    return { OR: [{ sourceName: null }, { sourceName: "" }] };
  }
  return {
    OR: [{ sourceName: sourceNameParam }, { sourceName: null }, { sourceName: "" }],
  };
}

function nearlyEqual(a: number | null, b: number | null, tolerance = 0.51) {
  if (a === null || a === undefined || b === null || b === undefined) return false;
  return Math.abs(a - b) <= tolerance;
}

/** ✅ 安全取数组：兼容 array / {spec:[]} / {rows:[]} */
function normalizeToList(parsed: any): unknown[] {
  if (Array.isArray(parsed)) return parsed;
  if (Array.isArray((parsed as any)?.spec)) return (parsed as any).spec;
  if (Array.isArray((parsed as any)?.rows)) return (parsed as any).rows;
  if (parsed && typeof parsed === "object" && Array.isArray((parsed as any).calculatedRows))
    return (parsed as any).calculatedRows;
  if (parsed && typeof parsed === "object" && Array.isArray((parsed as any).spec))
    return (parsed as any).spec;
  return [];
}

/**
 * ✅ 去掉“型号末尾的厚度”
 * - 80*40*20*2.75 + thickness=2.75 -> 80*40*20
 * - 支持 × x X 作为分隔符
 * - ⚠️ 只在“最后一段是数字厚度”时剥离，避免误伤 c 型钢这种纯数字型号
 */
function stripThicknessFromModel(modelRaw: string, thickRaw: string) {
  const model = (modelRaw || "").trim();
  const thick = (thickRaw || "").trim();
  if (!model || !thick) return model;

  const m = model.replace(/[×xX]/g, "*");
  const parts = m
    .split("*")
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length < 2) return model;

  const last = parts[parts.length - 1];

  const a = Number(last);
  const b = Number(thick);

  // ✅ 只有两者都能转成数字才认为是“厚度段”，否则不要剥离
  if (!Number.isFinite(a) || !Number.isFinite(b)) return model;

  const same = Math.abs(a - b) < 1e-6;
  if (!same) return model;

  return parts.slice(0, -1).join("*");
}

/** ✅ 多字段提取“型号/规格”（解决 c_steel 在不同数据源字段名不一致） */
function pickModel(r: any) {
  const raw =
    cleanStrOrNull((r as any)?.spec) ||
    cleanStrOrNull((r as any)?.model) ||
    cleanStrOrNull((r as any)?.spec) ||
    cleanStrOrNull((r as any)?.width) ||
    cleanStrOrNull((r as any)?.size) ||
    cleanStrOrNull((r as any)?.name) ||
    "";
  return raw;
}

/** ✅ 多字段提取厚度 */
function pickThickness(r: unknown, fallback = "") {
  return (
    cleanStrOrNull((r as any)?.thickness) ||
    cleanStrOrNull((r as any)?.thk) ||
    cleanStrOrNull((r as any)?.t) ||
    cleanStrOrNull((r as any)?.thick) ||
    fallback
  );
}

/** ✅ 多字段提取材质（不要强兜 Q235B，空就空，前端可显示 -） */
function pickMaterial(r: any) {
  return (
    cleanStrOrNull((r as any)?.material) ||
    cleanStrOrNull((r as any)?.mat) ||
    cleanStrOrNull((r as any)?.steel) ||
    ""
  );
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const basePriceId = searchParams.get("basePriceId");
    const productTypeParam = searchParams.get("productType"); // 可选
    const listMode = searchParams.get("list"); // "suppliers"

    // =================================================================
    // 场景 A: 获取【全量】供应商/快照列表
    // =================================================================
    if (listMode === "suppliers") {
      const [pipeSnapshots, steelSnapshots, basePrices] = await prisma.$transaction([
        prisma.pipeSnapshot.findMany({
          orderBy: { id: "desc" },
          take: 20,
          select: {
            id: true,
            productType: true,
            factory: true,
            warehouseName: true,
            createdAt: true,
          },
        }),
        prisma.steelSnapshot.findMany({
          orderBy: { id: "desc" },
          take: 20,
          select: {
            id: true,
            profileType: true,
            factory: true,
            warehouseName: true,
            createdAt: true,
          },
        }),
        prisma.productbaseprice.findMany({
          orderBy: { id: "desc" },
          take: 20,
          select: {
            id: true,
            productType: true,
            factory: true,
            warehouseName: true,
            updatedAt: true,
          },
        }),
      ]);

      const pipeItems = pipeSnapshots.map((s) => ({
        basePriceId: s.id,
        snapshotType: "pipe" as const,
        productType: normalizeProductType(s.productType),
        source: s.factory,
        warehouseName: s.warehouseName,
        category: "管材",
        updatedAt: s.createdAt,
      }));

      const steelItems = steelSnapshots.map((s) => ({
        basePriceId: s.id,
        snapshotType: "profile" as const,
        productType: normalizeProductType(s.profileType),
        source: s.factory,
        warehouseName: s.warehouseName,
        category: "型钢",
        updatedAt: s.createdAt,
      }));

      const baseItems = basePrices.map((s) => ({
        basePriceId: s.id,
        snapshotType: "base" as const,
        productType: normalizeProductType(s.productType),
        source: s.factory,
        warehouseName: s.warehouseName,
        category: "基础价",
        updatedAt: s.updatedAt,
      }));

      return NextResponse.json({ ok: true, items: [...pipeItems, ...steelItems, ...baseItems] });
    }

    // =================================================================
    // 场景 B: 获取具体详情 + 返回“审计结果”
    // =================================================================
    const sourceNameParam = (searchParams.get("sourceName") || "").toString().trim();

    // =================================================================
    // 场景 B1: 用 productType + sourceKey 获取最新基础价 specJson
    // =================================================================
    if (!basePriceId && productTypeParam && sourceNameParam) {
      const pt = normalizeProductType(productTypeParam) || productTypeParam;

      const latestBase = await prisma.productbaseprice.findFirst({
        where: {
          productType: pt,
          OR: [{ sourceName: sourceNameParam }, { factory: sourceNameParam }],
        },
        orderBy: { updatedAt: "desc" },
      });

      if (!latestBase) {
        return NextResponse.json(
          { ok: false, msg: "未找到对应基础价记录" },
          { status: 404 }
        );
      }

      const jsonContent = (latestBase as any)?.specJson || (latestBase as any)?.spec_json || null;
      let parsed: unknown = null;
      if (jsonContent) {
        parsed = jsonContent;
        if (typeof jsonContent === "string") {
          try {
            parsed = JSON.parse(jsonContent);
          } catch {
            parsed = null;
          }
        }
      }

      const list = normalizeToList(parsed);

      const factoryName = normalizeSourceName(
        (latestBase as any).sourceName || (latestBase as any).factory
      );
      const rawRules = await prisma.productpricerule.findMany({
        where: {
          productType: pt,
          isActive: true,
          ...sourceWhereForQuery(factoryName),
        },
        orderBy: [{ ruleType: "asc" }, { condition: "asc" }],
      });

      const rules: PriceRuleRow[] = rawRules.map((r: any) => ({
        ...(r as any),
        condition: (r as any)?.condition ?? "",
      }));

      const normalizedSpec: SpecItem[] = (list || []).map((item: any) => {
        const itemThickness = cleanStrOrNull((item as any)?.thickness);
        const itemWidth = cleanStrOrNull((item as any)?.width);
        const itemMaterial = cleanStrOrNull((item as any)?.material);
        const modelForDisplay =
          cleanStrOrNull((item as any)?.spec) ||
          cleanStrOrNull((item as any)?.model) ||
          cleanStrOrNull((item as any)?.specification) ||
          cleanStrOrNull((item as any)?.size) ||
          null;

        const thickness = itemThickness || ("" as any);

        const rawModel =
          cleanStrOrNull((item as any)?.spec) ||
          cleanStrOrNull((item as any)?.model) ||
          cleanStrOrNull((item as any)?.width) ||
          cleanStrOrNull((item as any)?.spec) ||
          "";

        const width = itemWidth || stripThicknessFromModel(rawModel, thickness);
        const material = itemMaterial || ("" as any);

        const snapshotTax = Number(
          (item as any)?.costTaxIncluded ??
            (item as any)?.finalTaxIncluded ??
            (item as any)?.taxPrice ??
            0
        );
        const snapshotNet = Number(
          (item as any)?.costNet ?? (item as any)?.finalNet ?? (item as any)?.netPrice ?? 0
        );

        let auditTax: number | null = null;
        let auditOk = false;
        let auditMsg: string | null = null;
        let auditHits: unknown[] = [];

        try {
          const specForEngine = {
            thickness: normalizeSpecValue(itemThickness ?? thickness),
            width: normalizeSpecValue(itemWidth ?? width),
            material: cleanStrOrNull(itemMaterial ?? material),
            usage: cleanStrOrNull((item as any)?.usage),
            model: cleanStrOrNull((item as any)?.model),
            specification: cleanStrOrNull((item as any)?.specification),
            spec: cleanStrOrNull((item as any)?.spec) || cleanStrOrNull(rawModel),
            size: cleanStrOrNull((item as any)?.size),
            specRaw: cleanStrOrNull((item as any)?.specRaw),
            stripWidth: normalizeSpecValue((item as any)?.stripWidth),
          };

          const out = computePriceByEngine({
            productType: pt,
            spec: specForEngine,
            base: {
              basePrice: toNumberOrNull((latestBase as any)?.basePrice) ?? 0,
              profitWithTax: toNumberOrNull((latestBase as any)?.profitWithTax) ?? 0,
              discountRate: toNumberOrNull((latestBase as any)?.discountRate) ?? 0.08,
              includeTax:
                (latestBase as any)?.includeTax === null ||
                (latestBase as any)?.includeTax === undefined
                  ? true
                  : Boolean((latestBase as any)?.includeTax),
            },
            rules,
          });

          auditTax = (out as any)?.finalTaxIncluded;
          auditHits = (out as any)?.hits || (out as any)?.ruleHits || [];
          auditOk = nearlyEqual(auditTax, snapshotTax, 0.51);
        } catch (e: any) {
          auditMsg = (e as Error)?.message || "审计计算异常";
        }

        const delta = auditTax == null ? null : auditTax - snapshotTax;
        if (auditTax == null) auditMsg = auditMsg || "审计失败：参数不足";
        else if (!auditOk) auditMsg = `不一致 Δ=${delta}`;

        const snapshotHits = (item as any)?.ruleHits || (item as any)?.hits || [];

        return {
          thickness,
          width,
          material,
          weight: Number((item as any)?.weight || 0),
          costTaxIncluded: snapshotTax,
          costNet: snapshotNet,
          totalAdjust: Number((item as any)?.totalAdjust || (item as any)?.ruleAdd || 0),
          ruleHits: snapshotHits.length ? snapshotHits : auditHits,
          auditTaxIncluded: auditTax,
          auditDelta: delta,
          auditOk,
          auditMsg,
          ...(modelForDisplay
            ? {
                spec: modelForDisplay,
                specification: modelForDisplay,
                model: modelForDisplay,
              }
            : {}),
        };
      });

      return NextResponse.json({
        ok: true,
        items: [
          {
            basePriceId: (latestBase as any).id,
            productType: pt,
            source: (latestBase as any).sourceName || (latestBase as any).factory || "",
            warehouseName: (latestBase as any).warehouseName || null,
            updatedAt: (latestBase as any).updatedAt,
            specCount: normalizedSpec.length,
            spec: normalizedSpec,
          },
        ],
      });
    }

    if (basePriceId) {
      const id = Number(basePriceId);
      if (!Number.isFinite(id) || id <= 0) {
        return NextResponse.json({ ok: false, msg: "basePriceId 无效" }, { status: 400 });
      }

      let rawData: unknown = null;
      let type: "base" | "pipe" | "profile" = "base";

      const snapshotType = (searchParams.get("snapshotType") || "").toString().trim();

      if (snapshotType === "pipe") {
        rawData = await prisma.pipeSnapshot.findUnique({ where: { id } });
        type = "pipe";
      } else if (snapshotType === "profile") {
        rawData = await prisma.steelSnapshot.findUnique({ where: { id } });
        type = "profile";
      } else if (snapshotType === "base") {
        rawData = await prisma.productbaseprice.findUnique({ where: { id } });
        type = "base";
      }

      // 兼容旧前端：用 productType 辅助定位
      if (!rawData && productTypeParam) {
        const pt = normalizeProductType(productTypeParam) || productTypeParam;
        if (pt && isPipeType(pt)) {
          rawData = await prisma.pipeSnapshot.findUnique({ where: { id } });
          if (rawData) type = "pipe";
        } else if (pt && isProfileType(pt)) {
          rawData = await prisma.steelSnapshot.findUnique({ where: { id } });
          if (rawData) type = "profile";
        }
      }

      // 兜底暴力查
      if (!rawData) {
        rawData = await prisma.pipeSnapshot.findUnique({ where: { id } });
        if (rawData) type = "pipe";
        else {
          rawData = await prisma.steelSnapshot.findUnique({ where: { id } });
          if (rawData) type = "profile";
          else {
            rawData = await prisma.productbaseprice.findUnique({ where: { id } });
            if (rawData) type = "base";
          }
        }
      }

      if (!rawData) {
        return NextResponse.json(
          { ok: false, msg: "ID未找到，请确认该记录是否存在" },
          { status: 404 }
        );
      }

      // -----------------------------
      // 1) 读取 JSON
      // -----------------------------
      const jsonContent =
        type === "base"
          ? (rawData as any)?.specJson || (rawData as any)?.spec_json || null
          : (rawData as any)?.snapshotJson || (rawData as any)?.specJson || null;

      // DEBUG: Log raw JSON content
      console.log("DEBUG: raw data keys:", Object.keys(rawData));
      console.log("DEBUG: specJson content:", (rawData as any)?.specJson);
      console.log("DEBUG: snapshotJson content:", (rawData as any)?.snapshotJson);

      let parsed: unknown = null;
      if (jsonContent) {
        parsed = jsonContent;
        if (typeof jsonContent === "string") {
          try {
            parsed = JSON.parse(jsonContent);
          } catch {
            parsed = null;
          }
        }
      }

      const list = normalizeToList(parsed);

      // DEBUG: Log parsed list
      console.log("DEBUG: parsed list length:", list.length);
      console.log("DEBUG: first 3 items:", list.slice(0, 3));

      // -----------------------------
      // 2) base：清洗 + 审计（规则重跑）
      // -----------------------------
      if (type === "base") {
        const pTypeRaw = (rawData as any)?.productType || "";
        const pType = normalizeProductType(pTypeRaw) || String(pTypeRaw || "");

        const factoryName = normalizeSourceName(
          (rawData as any)?.sourceName || (rawData as any)?.factory
        );
        const rawRules = await prisma.productpricerule.findMany({
          where: {
            productType: pType,
            isActive: true,
            ...sourceWhereForQuery(factoryName),
          },
          orderBy: [{ ruleType: "asc" }, { condition: "asc" }],
        });

        const rules: PriceRuleRow[] = rawRules.map((r: any) => ({
          ...(r as any),
          condition: (r as any)?.condition ?? "",
        }));

        const normalizedSpec: SpecItem[] = (list || []).map((item: any) => {
          const itemThickness = cleanStrOrNull((item as any)?.thickness);
          const itemWidth = cleanStrOrNull((item as any)?.width);
          const itemMaterial = cleanStrOrNull((item as any)?.material);
          const modelForDisplay =
            cleanStrOrNull((item as any)?.spec) ||
            cleanStrOrNull((item as any)?.model) ||
            cleanStrOrNull((item as any)?.specification) ||
            cleanStrOrNull((item as any)?.size) ||
            null;

          const thickness = itemThickness || ("" as any);

          const rawModel =
            cleanStrOrNull((item as any)?.spec) ||
            cleanStrOrNull((item as any)?.model) ||
            cleanStrOrNull((item as any)?.width) ||
            cleanStrOrNull((item as any)?.spec) ||
            "";

          const width = itemWidth || stripThicknessFromModel(rawModel, thickness);
          const material = itemMaterial || ("" as any);

          const snapshotTax = Number(
            (item as any)?.costTaxIncluded ?? (item as any)?.finalTaxIncluded ?? (item as any)?.taxPrice ?? 0
          );
          const snapshotNet = Number(
            (item as any)?.costNet ?? (item as any)?.finalNet ?? (item as any)?.netPrice ?? 0
          );

          let auditTax: number | null = null;
          let auditOk = false;
          let auditMsg: string | null = null;
          let auditHits: unknown[] = [];

          try {
            const specForEngine = {
              thickness: normalizeSpecValue(itemThickness ?? thickness),
              width: normalizeSpecValue(itemWidth ?? width),
              material: cleanStrOrNull(itemMaterial ?? material),
              usage: cleanStrOrNull((item as any)?.usage),
              model: cleanStrOrNull((item as any)?.model),
              specification: cleanStrOrNull((item as any)?.specification),
              spec: cleanStrOrNull((item as any)?.spec) || cleanStrOrNull(rawModel),
              size: cleanStrOrNull((item as any)?.size),
              specRaw: cleanStrOrNull((item as any)?.specRaw),
              stripWidth: normalizeSpecValue((item as any)?.stripWidth),
            };

            const out = computePriceByEngine({
              productType: pType,
              spec: specForEngine,
              base: {
                basePrice: toNumberOrNull((rawData as any)?.basePrice) ?? 0,
                profitWithTax: toNumberOrNull((rawData as any)?.profitWithTax) ?? 0,
                discountRate: toNumberOrNull((rawData as any)?.discountRate) ?? 0.08,
                includeTax:
                  (rawData as any)?.includeTax === null ||
                  (rawData as any)?.includeTax === undefined
                    ? true
                    : Boolean((rawData as any)?.includeTax),
              },
              rules,
            });

            auditTax = (out as any)?.finalTaxIncluded;
            auditHits = (out as any)?.hits || (out as any)?.ruleHits || [];
            auditOk = nearlyEqual(auditTax, snapshotTax, 0.51);
          } catch (e: any) {
            auditMsg = (e as Error)?.message || "审计计算异常";
          }

          const delta = auditTax == null ? null : auditTax - snapshotTax;
          if (auditTax == null) auditMsg = auditMsg || "审计失败：参数不足";
          else if (!auditOk) auditMsg = `不一致 Δ=${delta}`;

          const snapshotHits = (item as any)?.ruleHits || (item as any)?.hits || [];

          return {
            thickness,
            width,
            material,
            weight: Number((item as any)?.weight || 0),
            costTaxIncluded: snapshotTax,
            costNet: snapshotNet,
            totalAdjust: Number((item as any)?.totalAdjust || (item as any)?.ruleAdd || 0),
            ruleHits: snapshotHits.length ? snapshotHits : auditHits,
            auditTaxIncluded: auditTax,
            auditDelta: delta,
            auditOk,
            auditMsg,
            ...(modelForDisplay
              ? {
                  spec: modelForDisplay,
                  specification: modelForDisplay,
                  model: modelForDisplay,
                }
              : {}),
          };
        });

        return NextResponse.json({
          ok: true,
          items: [
            {
              basePriceId: (rawData as any)?.id,
              snapshotType: "base",
              productType: pType,
              source: (rawData as any)?.factory,
              warehouseName: (rawData as any)?.warehouseName,
              updatedAt: (rawData as any)?.updatedAt,
              specCount: normalizedSpec.length,
              spec: normalizedSpec,
            },
          ],
        });
      }

      // -----------------------------
      // 3) pipe：统一"型号/厚度/材质"提取（避免字段不一致导致型号错）
      // -----------------------------
      if (type === "pipe") {
        const pt =
          normalizeProductType((rawData as any)?.productType) ||
          (rawData as any)?.productType ||
          "";
        const normalizedSpec: SpecItem[] = (list || []).map((r: any) => {
          const thickness = pickThickness(r, "");
          const rawModel = pickModel(r) || "未定义";
          const width = stripThicknessFromModel(rawModel, thickness);
          const material = pickMaterial(r);

          return {
            thickness,
            width,
            material,
            weight: 0,
            costTaxIncluded: Number(
              (r as any)?.priceTax || (r as any)?.taxPrice || (r as any)?.price || 0
            ),
            costNet: Number((r as any)?.priceNet || (r as any)?.netPrice || 0),
            totalAdjust: 0,
            ruleHits: [],
            auditTaxIncluded: null,
            auditDelta: null,
            auditOk: false,
            auditMsg: "暂不支持审计（管材）",
          };
        });

        return NextResponse.json({
          ok: true,
          items: [
            {
              basePriceId: (rawData as any)?.id,
              snapshotType: "pipe",
              productType: pt,
              source: (rawData as any)?.factory,
              warehouseName: (rawData as any)?.warehouseName,
              updatedAt: (rawData as any)?.createdAt,
              specCount: normalizedSpec.length,
              spec: normalizedSpec,
            },
          ],
        });
      }

      // -----------------------------
      // 4) profile：统一"型号/厚度/材质"提取（修复 c_steel 型号不对）
      // -----------------------------
      {
        const pt =
          normalizeProductType((rawData as any)?.profileType) ||
          normalizeProductType((rawData as any)?.productType) ||
          (rawData as any)?.profileType ||
          (rawData as any)?.productType ||
          "";

        const normalizedSpec: SpecItem[] = (list || []).map((r: any) => {
          const thickness = pickThickness(r, ""); // ✅ 不要默认"标"，否则会影响 strip 判断
          const rawModel = pickModel(r) || "未定义";
          const width = stripThicknessFromModel(rawModel, thickness); // ✅ 只在"厚度数字"时剥离
          const material = pickMaterial(r);
          const tax = Number(
            (r as any)?.priceTax ? ((r as any)?.taxPrice ? (r as any)?.price : 0) : 0
          );
          const net = Number((r as any)?.priceNet ? ((r as any)?.netPrice ? 0 : 0) : 0);

          return {
            thickness: thickness || "",
            width,
            material,
            weight: Number((r as any)?.weightPerMeter || (r as any)?.weight || 0),
            costTaxIncluded: tax,
            costNet: net,
            totalAdjust: 0,
            ruleHits: [],
            auditTaxIncluded: null,
            auditDelta: null,
            auditOk: false,
            auditMsg: "暂不支持审计（型钢）",
          };
        });

        return NextResponse.json({
          ok: true,
          items: [
            {
              basePriceId: (rawData as any)?.id,
              snapshotType: "profile",
              productType: pt,
              source: (rawData as any)?.factory,
              warehouseName: (rawData as any)?.warehouseName,
              updatedAt: (rawData as any)?.createdAt,
              specCount: normalizedSpec.length,
              spec: normalizedSpec,
            },
          ],
        });
      }
    }

    return NextResponse.json({ ok: false, msg: "缺少参数" }, { status: 400 });
  } catch (err: any) {
    console.error("API Error:", err);
    return NextResponse.json(
      { ok: false, msg: (err as Error)?.message || "服务器错误" },
      { status: 500 }
    );
  }
}
