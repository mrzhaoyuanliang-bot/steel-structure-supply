// src/app/api/admin/spec-json/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PriceRuleRow } from "@/lib/pricing/priceRuleTypes";
import { computePriceByEngine, cleanStrOrNull, toNumberOrNull } from "@/lib/pricing/priceEngine";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";
import { SafeInput } from "@/types/common";

export const runtime = "nodejs";

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

const toArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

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
  "strip_galvanized_round_pipe",
  "zam_round_pipe",
  "square_rect_pipe",
  "galvanized_square_rect_pipe",
  "strip_galvanized_square_rect_pipe",
  "zam_square_rect_pipe",
  "pipe_black",
  "pipe_welded",
  "spiral_weld_pipe",
];

const PROFILE_TYPES = [
  "angle_steel",
  "angle_steel_gi",
  "channel_steel",
  "u_steel",
  "u_steel_gi",
  "i_beam",
  "i_beam_gi",
  "h_beam",
  "h_steel",
  "flat_bar",
  "flat_hot_steel",
  "flat_gi_steel",
  "round_steel",
  "round_gi_steel",
  "c_steel",
];

const isPipeType = (type: string) => PIPE_TYPES.includes(type);
const isProfileType = (type: string) => PROFILE_TYPES.includes(type);

/** ✅ 把任意输入（code/中文label/alias）归一成 catalog code */
function normalizeProductType(input: unknown): string | null {
  const raw = (input ? input : "").toString().trim();
  if (!raw) return null;

  const byCode = PRODUCT_CATALOG.find((p) => p.code === raw);
  if (byCode) return byCode.code;

  const byLabel = PRODUCT_CATALOG.find((p) => p.label === raw);
  if (byLabel) return byLabel.code;

  const byAlias = PRODUCT_CATALOG.find((p) => Array.isArray(p.alias) && p.alias.includes(raw));
  if (byAlias) return byAlias.code;

  return raw;
}

/** ✅ 规格字段归一：空串->null；数字字符串->number；其他字符串原样 */
function normalizeSpecValue(v: unknown) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s) return null;
  const n = toNumberOrNull(s);
  if (n !== null && n !== undefined) return n;
  return s;
}

function toStr(v: unknown): string {
  return v ? String(v).trim() : "";
}

function normalizeSourceName(v: unknown): string | null {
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
function normalizeToList(parsed: unknown): unknown[] {
  if (Array.isArray(parsed)) return parsed;
  const record = asRecord(parsed);
  if (Array.isArray(record?.spec)) return record?.spec;
  if (Array.isArray(record?.rows)) return record?.rows;
  if (Array.isArray(record?.calculatedRows)) return record?.calculatedRows;
  if (Array.isArray(record?.spec)) return record?.spec;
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
function pickModel(r: unknown) {
  const record = asRecord(r);
  const raw =
    cleanStrOrNull(record?.spec as SafeInput) ||
    cleanStrOrNull(record?.model as SafeInput) ||
    cleanStrOrNull(record?.spec as SafeInput) ||
    cleanStrOrNull(record?.width as SafeInput) ||
    cleanStrOrNull(record?.size as SafeInput) ||
    cleanStrOrNull(record?.name as SafeInput) ||
    "";
  return raw;
}

/** ✅ 多字段提取厚度 */
function pickThickness(r: unknown, fallback = "") {
  const record = asRecord(r);
  return (
    cleanStrOrNull(record?.thickness as SafeInput) ||
    cleanStrOrNull(record?.thk as SafeInput) ||
    cleanStrOrNull(record?.t as SafeInput) ||
    cleanStrOrNull(record?.thick as SafeInput) ||
    fallback
  );
}

/** ✅ 多字段提取材质（不要强兜 Q235B，空就空，前端可显示 -） */
function pickMaterial(r: unknown) {
  const record = asRecord(r);
  return (
    cleanStrOrNull(record?.material as SafeInput) ||
    cleanStrOrNull(record?.mat as SafeInput) ||
    cleanStrOrNull(record?.steel as SafeInput) ||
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
        return NextResponse.json({ ok: false, msg: "未找到对应基础价记录" }, { status: 404 });
      }

      const latestBaseRecord = asRecord(latestBase) || {};
      const jsonContent = latestBaseRecord.specJson ?? latestBaseRecord.spec_json ?? null;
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
        latestBaseRecord.sourceName ?? latestBaseRecord.factory
      );
      const rawRules = await prisma.productpricerule.findMany({
        where: {
          productType: pt,
          isActive: true,
          ...sourceWhereForQuery(factoryName),
        },
        orderBy: [{ ruleType: "asc" }, { condition: "asc" }],
      });

      const rules: PriceRuleRow[] = rawRules.map((r) => ({
        ...r,
        condition: r.condition ?? "",
      }));

      const normalizedSpec: SpecItem[] = (list || []).map((item) => {
        const itemRecord = asRecord(item) || {};
        const itemThickness = cleanStrOrNull(itemRecord.thickness as SafeInput);
        const itemWidth = cleanStrOrNull(itemRecord.width as SafeInput);
        const itemMaterial = cleanStrOrNull(itemRecord.material as SafeInput);
        const modelForDisplay =
          cleanStrOrNull(itemRecord.spec as SafeInput) ||
          cleanStrOrNull(itemRecord.model as SafeInput) ||
          cleanStrOrNull(itemRecord.specification as SafeInput) ||
          cleanStrOrNull(itemRecord.size as SafeInput) ||
          null;

        const thickness = itemThickness || "";

        const rawModel =
          cleanStrOrNull(itemRecord.spec as SafeInput) ||
          cleanStrOrNull(itemRecord.model as SafeInput) ||
          cleanStrOrNull(itemRecord.width as SafeInput) ||
          cleanStrOrNull(itemRecord.spec as SafeInput) ||
          "";

        const width = itemWidth || stripThicknessFromModel(rawModel, thickness);
        const material = itemMaterial || "";

        const snapshotTax = Number(
          itemRecord.costTaxIncluded ?? itemRecord.finalTaxIncluded ?? itemRecord.taxPrice ?? 0
        );
        const snapshotNet = Number(
          itemRecord.costNet ?? itemRecord.finalNet ?? itemRecord.netPrice ?? 0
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
            usage: cleanStrOrNull(itemRecord.usage as SafeInput),
            model: cleanStrOrNull(itemRecord.model as SafeInput),
            specification: cleanStrOrNull(itemRecord.specification as SafeInput),
            spec: cleanStrOrNull(itemRecord.spec as SafeInput) || cleanStrOrNull(rawModel),
            size: cleanStrOrNull(itemRecord.size as SafeInput),
            specRaw: cleanStrOrNull(itemRecord.specRaw as SafeInput),
            stripWidth: normalizeSpecValue(itemRecord.stripWidth),
          };

          const out = computePriceByEngine({
            productType: pt,
            spec: specForEngine,
            base: {
              basePrice: toNumberOrNull(latestBaseRecord.basePrice) ?? 0,
              profitWithTax: toNumberOrNull(latestBaseRecord.profitWithTax) ?? 0,
              profitWithoutTax: toNumberOrNull(latestBaseRecord.profitWithoutTax) ?? 0,
              discountRate: toNumberOrNull(latestBaseRecord.discountRate) ?? 0.08,
              includeTax:
                latestBaseRecord.includeTax === null || latestBaseRecord.includeTax === undefined
                  ? true
                  : Boolean(latestBaseRecord.includeTax),
            },
            rules,
          });

          const outRecord = asRecord(out) || {};
          auditTax = toNumberOrNull(outRecord.finalTaxIncluded);
          auditHits = toArray(outRecord.hits ?? outRecord.ruleHits);
          auditOk = nearlyEqual(auditTax, snapshotTax, 0.51);
        } catch (e) {
          auditMsg = e instanceof Error ? e.message : "审计计算异常";
        }

        const delta = auditTax == null ? null : auditTax - snapshotTax;
        if (auditTax == null) auditMsg = auditMsg || "审计失败：参数不足";
        else if (!auditOk) auditMsg = `不一致 Δ=${delta}`;

        const snapshotHits = toArray(itemRecord.ruleHits ?? itemRecord.hits);

        return {
          thickness,
          width,
          material,
          costTaxIncluded: snapshotTax,
          costNet: snapshotNet,
          weight: Number(itemRecord.weight || 0),
          totalAdjust: Number(itemRecord.totalAdjust || itemRecord.ruleAdd || 0),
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
            basePriceId: latestBaseRecord.id,
            productType: pt,
            source: (latestBaseRecord.sourceName || latestBaseRecord.factory || "") as string,
            warehouseName: (latestBaseRecord.warehouseName as string | null) || null,
            updatedAt: latestBaseRecord.updatedAt,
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
      const rawRecord = asRecord(rawData) || {};
      const jsonContent =
        type === "base"
          ? (rawRecord.specJson ?? rawRecord.spec_json ?? null)
          : (rawRecord.snapshotJson ?? rawRecord.specJson ?? null);

      // DEBUG: Log raw JSON content
      console.log("DEBUG: raw data keys:", Object.keys(rawRecord));
      console.log("DEBUG: specJson content:", rawRecord.specJson);
      console.log("DEBUG: snapshotJson content:", rawRecord.snapshotJson);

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
        const pTypeRaw = rawRecord.productType || "";
        const pType = normalizeProductType(pTypeRaw) || String(pTypeRaw || "");

        const factoryName = normalizeSourceName(rawRecord.sourceName || rawRecord.factory);
        const rawRules = await prisma.productpricerule.findMany({
          where: {
            productType: pType,
            isActive: true,
            ...sourceWhereForQuery(factoryName),
          },
          orderBy: [{ ruleType: "asc" }, { condition: "asc" }],
        });

        const rules: PriceRuleRow[] = rawRules.map((r) => ({
          ...r,
          condition: r.condition ?? "",
        }));

        const normalizedSpec: SpecItem[] = (list || []).map((item) => {
          const itemRecord = asRecord(item) || {};
          const itemThickness = cleanStrOrNull(itemRecord.thickness as SafeInput);
          const itemWidth = cleanStrOrNull(itemRecord.width as SafeInput);
          const itemMaterial = cleanStrOrNull(itemRecord.material as SafeInput);
          const modelForDisplay =
            cleanStrOrNull(itemRecord.spec as SafeInput) ||
            cleanStrOrNull(itemRecord.model as SafeInput) ||
            cleanStrOrNull(itemRecord.specification as SafeInput) ||
            cleanStrOrNull(itemRecord.size as SafeInput) ||
            null;

          const thickness = itemThickness || "";

          const rawModel =
            cleanStrOrNull(itemRecord.spec as SafeInput) ||
            cleanStrOrNull(itemRecord.model as SafeInput) ||
            cleanStrOrNull(itemRecord.width as SafeInput) ||
            cleanStrOrNull(itemRecord.spec as SafeInput) ||
            "";

          const width = itemWidth || stripThicknessFromModel(rawModel, thickness);
          const material = itemMaterial || "";

          const snapshotTax = Number(
            itemRecord.costTaxIncluded ?? itemRecord.finalTaxIncluded ?? itemRecord.taxPrice ?? 0
          );
          const snapshotNet = Number(
            itemRecord.costNet ?? itemRecord.finalNet ?? itemRecord.netPrice ?? 0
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
              usage: cleanStrOrNull(itemRecord.usage as SafeInput),
              model: cleanStrOrNull(itemRecord.model as SafeInput),
              specification: cleanStrOrNull(itemRecord.specification as SafeInput),
              spec: cleanStrOrNull(itemRecord.spec as SafeInput) || cleanStrOrNull(rawModel),
              size: cleanStrOrNull(itemRecord.size as SafeInput),
              specRaw: cleanStrOrNull(itemRecord.specRaw as SafeInput),
              stripWidth: normalizeSpecValue(itemRecord.stripWidth),
            };

            const out = computePriceByEngine({
              productType: pType,
              spec: specForEngine,
              base: {
                basePrice: toNumberOrNull(rawRecord.basePrice) ?? 0,
                profitWithTax: toNumberOrNull(rawRecord.profitWithTax) ?? 0,
                profitWithoutTax: toNumberOrNull(rawRecord.profitWithoutTax) ?? 0,
                discountRate: toNumberOrNull(rawRecord.discountRate) ?? 0.08,
                includeTax:
                  rawRecord.includeTax === null || rawRecord.includeTax === undefined
                    ? true
                    : Boolean(rawRecord.includeTax),
              },
              rules,
            });

            const outRecord = asRecord(out) || {};
            auditTax = toNumberOrNull(outRecord.finalTaxIncluded);
            auditHits = toArray(outRecord.hits ?? outRecord.ruleHits);
            auditOk = nearlyEqual(auditTax, snapshotTax, 0.51);
          } catch (e) {
            auditMsg = e instanceof Error ? e.message : "审计计算异常";
          }

          const delta = auditTax == null ? null : auditTax - snapshotTax;
          if (auditTax == null) auditMsg = auditMsg || "审计失败：参数不足";
          else if (!auditOk) auditMsg = `不一致 Δ=${delta}`;

          const snapshotHits = toArray(itemRecord.ruleHits ?? itemRecord.hits);

          return {
            thickness,
            width,
            material,
            weight: Number(itemRecord.weight || 0),
            costTaxIncluded: snapshotTax,
            costNet: snapshotNet,
            totalAdjust: Number(itemRecord.totalAdjust || itemRecord.ruleAdd || 0),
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
              basePriceId: rawRecord.id,
              snapshotType: "base",
              productType: pType,
              source: rawRecord.factory,
              warehouseName: rawRecord.warehouseName,
              updatedAt: rawRecord.updatedAt,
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
          normalizeProductType(rawRecord.productType) || (rawRecord.productType as string) || "";
        const normalizedSpec: SpecItem[] = (list || []).map((r) => {
          const rowRecord = asRecord(r) || {};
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
              rowRecord.priceTax || rowRecord.taxPrice || rowRecord.price || 0
            ),
            costNet: Number(rowRecord.priceNet || rowRecord.netPrice || 0),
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
              basePriceId: rawRecord.id,
              snapshotType: "pipe",
              productType: pt,
              source: rawRecord.factory,
              warehouseName: rawRecord.warehouseName,
              updatedAt: rawRecord.createdAt,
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
          normalizeProductType(rawRecord.profileType) ||
          normalizeProductType(rawRecord.productType) ||
          (rawRecord.profileType as string) ||
          (rawRecord.productType as string) ||
          "";

        const normalizedSpec: SpecItem[] = (list || []).map((r) => {
          const rowRecord = asRecord(r) || {};
          const thickness = pickThickness(r, ""); // ✅ 不要默认"标"，否则会影响 strip 判断
          const rawModel = pickModel(r) || "未定义";
          const width = stripThicknessFromModel(rawModel, thickness); // ✅ 只在"厚度数字"时剥离
          const material = pickMaterial(r);
          const tax = Number(rowRecord.priceTax ? (rowRecord.taxPrice ? rowRecord.price : 0) : 0);
          const net = Number(rowRecord.priceNet ? (rowRecord.netPrice ? 0 : 0) : 0);

          return {
            thickness: thickness || "",
            width,
            material,
            weight: Number(rowRecord.weightPerMeter || rowRecord.weight || 0),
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
              basePriceId: rawRecord.id,
              snapshotType: "profile",
              productType: pt,
              source: rawRecord.factory,
              warehouseName: rawRecord.warehouseName,
              updatedAt: rawRecord.createdAt,
              specCount: normalizedSpec.length,
              spec: normalizedSpec,
            },
          ],
        });
      }
    }

    return NextResponse.json({ ok: false, msg: "缺少参数" }, { status: 400 });
  } catch (err) {
    console.error("API Error:", err);
    return NextResponse.json(
      { ok: false, msg: err instanceof Error ? err.message : "服务器错误" },
      { status: 500 }
    );
  }
}
