// src/app/api/admin/steel-profile/route.ts

import { NextResponse, NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSteelHashRangeWeight } from "@/lib/specParser";
import {
  applySourceDefaultsToDraft,
  findDqzSourceDefaults,
  readDraftSourceLookup,
} from "@/lib/dqz-source-defaults";
import { scheduleFlatPriceUpsert } from "@/lib/pricing/flatPrice";
import { computePriceByEngine } from "@/lib/pricing/priceEngine";
import {
  getMatrixPublishStateMap,
  getPublishStateFromMap,
  setMatrixPublishState,
} from "@/lib/pricing/publishState";

export const runtime = "nodejs";

const STEEL_PROFILE_TYPES = [
  "angle_steel",
  "angle_steel_gi",
  "u_steel",
  "u_steel_gi",
  "h_steel",
  "i_beam",
  "i_beam_gi",
  "flat_bar",
  "flat_hot_steel",
  "flat_gi_steel",
  "round_steel",
  "round_gi_steel",
];

type LooseRecord = Record<string, unknown>;

type LatestSteelSnapshotSummary = {
  id: number;
  profileType: string;
  factory: string;
  warehouseName: string | null;
  snapshotJson: Prisma.JsonValue | null;
  createdAt: Date;
};

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

const toNumber = (value: unknown, fallback = 0) => {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const toStringSafe = (value: unknown, fallback = "") =>
  typeof value === "string" ? value : value == null ? fallback : String(value);

const normalizePack = (value: unknown): string | null => {
  const text = toStringSafe(value).trim();
  return text || null;
};

const resolveSourceName = (input: unknown, fallback: string | null = null) => {
  const sourceName = toStringSafe(asRecord(input)?.sourceName).trim();
  if (sourceName) return sourceName;
  return toStringSafe(fallback).trim() || null;
};

const resolveDraftSourceName = (input: unknown) => {
  const row = asRecord(input);
  return (
    toStringSafe(row?.sourceConfigName).trim() ||
    toStringSafe(row?.sourceName).trim() ||
    toStringSafe(row?.source).trim() ||
    null
  );
};

function extractMaterial(input: unknown): string | null {
  const text = toStringSafe(input).trim();
  if (!text) return null;
  if (/^[A-Za-z][A-Za-z0-9/.-]{1,31}$/.test(text)) {
    return text.toUpperCase();
  }
  const match = text.match(/材质[:：]?\s*([A-Za-z0-9]+(?:\/[A-Za-z0-9]+)?)/i);
  if (!match) return null;
  const material = toStringSafe(match[1]).toUpperCase();
  return material || null;
}

function extractWeightFromSpecRange(spec: string): number | null {
  return getSteelHashRangeWeight(spec);
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : null;
}

// ==========================================
// POST: 保存矩阵 + 核心计算 + 快照
// ==========================================
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const bodyRecord = asRecord(body) || {};
    const {
      profileType,
      factory,
      rows,
      warehouseName,
      latitude,
      longitude,
      discountRate,
      profitWithTax,
      profitWithoutTax,
      includeTax, // ⭐ 新增：进价是否含税 (true/false)
      draftBatchId,
    } = bodyRecord;

    const profileTypeStr = toStringSafe(profileType).trim();
    const factoryStr = toStringSafe(factory).trim();
    const warehouseNameStr = toStringSafe(warehouseName).trim();
    const warehouseNameValue = warehouseNameStr || null;
    const draftBatchIdStr = toStringSafe(draftBatchId).trim();
    const latitudeNum = latitude != null ? toNumber(latitude) : null;
    const longitudeNum = longitude != null ? toNumber(longitude) : null;

    if (!profileTypeStr || !factoryStr) {
      return NextResponse.json({ ok: false, error: "缺少必要字段" }, { status: 400 });
    }

    // 格式化数值
    const taxRate = discountRate ? toNumber(discountRate) : 0.08;
    const profitTax = profitWithTax ? toNumber(profitWithTax) : 0;
    const profitNoTax = profitWithoutTax ? toNumber(profitWithoutTax) : 0;
    const isInputTaxIncluded = includeTax !== false; // 默认为 true (含税进价)

    await prisma.$transaction(async (tx) => {
      // 1. 维护供应商
      let supplier = await tx.supplier.findFirst({ where: { name: factoryStr } });
      if (!supplier) {
        supplier = await tx.supplier.create({
          data: {
            name: factoryStr,
            shortName: factoryStr,
            warehouseName: warehouseNameValue,
            latitude: latitudeNum,
            longitude: longitudeNum,
          },
        });
      } else {
        await tx.supplier.update({
          where: { id: supplier.id },
          data: {
            warehouseName: warehouseNameValue,
            latitude: latitudeNum,
            longitude: longitudeNum,
          },
        });
      }

      // 2. 维护规则
      await tx.supplierRule.upsert({
        where: {
          supplierId_productType: { supplierId: supplier.id, productType: profileTypeStr },
        },
        update: {
          discountRateOverride: taxRate,
          profitWithTaxOverride: profitTax,
          profitWithoutTaxOverride: profitNoTax,
        },
        create: {
          supplierId: supplier.id,
          productType: profileTypeStr,
          discountRateOverride: taxRate,
          profitWithTaxOverride: profitTax,
          profitWithoutTaxOverride: profitNoTax,
        },
      });

      // 3. 维护价格行 (先删后加)
      await tx.steelProfilePrice.deleteMany({
        where: { profileType: profileTypeStr, factory: factoryStr },
      });

      // 🔥 核心：计算每行价格
      const calculatedRows = (Array.isArray(rows) ? rows : []).map((row) => {
        const rowRecord = asRecord(row) || {};
        const inputPrice = toNumber(rowRecord.priceTax); // 前端填写的“进价”
        const priceResult = computePriceByEngine({
          productType: profileTypeStr,
          spec: {},
          base: {
            basePrice: inputPrice,
            profitWithTax: profitTax,
            profitWithoutTax: profitNoTax,
            discountRate: taxRate,
            includeTax: isInputTaxIncluded,
          },
          rules: [],
        });

        return {
          profileType: profileTypeStr,
          factory: factoryStr,
          spec: toStringSafe(rowRecord.spec, ""),
          material:
            extractMaterial(rowRecord.material) ||
            extractMaterial(rowRecord.remark) ||
            extractMaterial(asRecord(rowRecord.rawJson)?.material) ||
            extractMaterial(asRecord(rowRecord.rawJson)?.remark) ||
            null,
          pack: normalizePack(rowRecord.pack) || normalizePack(asRecord(rowRecord.rawJson)?.pack),
          weightPerMeter:
            toNullableNumber(rowRecord.weightPerMeter) ??
            extractWeightFromSpecRange(toStringSafe(rowRecord.spec, "")),

          // ⭐ 存入计算后的最终价格
          priceTax: priceResult.finalTaxIncluded,
          priceNet: priceResult.finalNet,

          warehouseName: warehouseNameValue,
          latitude: latitudeNum,
          longitude: longitudeNum,
        };
      });

      const dbRows = calculatedRows.map((row) => {
        const plainRow = { ...row };
        return plainRow;
      });

      if (dbRows.length > 0) {
        await tx.steelProfilePrice.createMany({
          data: dbRows,
        });
      }

      // 4. 保存快照
      // 为了前端回显方便，我们把原始输入值(body)存进去
      // 为了预览方便，我们也把计算结果(calculatedRows)存进去
      const snapshotPayload = {
        ...bodyRecord,
        calculatedRows,
      } as Prisma.InputJsonValue;

      await tx.steelSnapshot.create({
        data: {
          profileType: profileTypeStr,
          factory: factoryStr,
          warehouseName: warehouseNameValue,
          latitude: latitudeNum,
          longitude: longitudeNum,
          snapshotJson: snapshotPayload,
        },
      });

      if (draftBatchIdStr) {
        await tx.dqzsteelRawPrice.deleteMany({
          where: { batchId: draftBatchIdStr },
        });
        await tx.importBatchLog.updateMany({
          where: { batchId: draftBatchIdStr, source: { in: ["dqzsteel_raw", "excel_raw"] } },
          data: {
            source: "dqzsteel_applied",
            updatedCount: calculatedRows.length,
          },
        });
      }
    });

    scheduleFlatPriceUpsert(profileTypeStr, []);
    return NextResponse.json({ ok: true, message: "保存并计算成功" });
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "服务器错误" },
      { status: 500 }
    );
  }
}

// ==========================================
// GET: 获取列表 or 详情
// ==========================================
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const batchId = searchParams.get("batchId");
    const profileType = searchParams.get("profileType");
    const factory = searchParams.get("factory");
    const snapshotId = searchParams.get("snapshotId");
    const historyMode = searchParams.get("history") === "1";

    if (batchId) {
      const rows = await prisma.dqzsteelRawPrice.findMany({
        where: {
          batchId,
          productType: { in: STEEL_PROFILE_TYPES },
        },
        orderBy: { id: "asc" },
      });
      if (!rows.length) {
        return NextResponse.json({ ok: false, error: "草稿批次不存在或已处理" }, { status: 404 });
      }
      const first = rows[0];
      const firstRaw = asRecord(first.rawJson);
      const lookup = readDraftSourceLookup(asRecord(first.rawJson), {
        productType: first.productType,
        factoryName: first.factoryName,
      });
      const sourceDefaults = await findDqzSourceDefaults(lookup);
      return NextResponse.json(
        applySourceDefaultsToDraft(
          {
            ok: true,
            mode: "draft",
            draftBatchId: batchId,
            profileType: first.productType,
            productType: first.productType,
            factory: first.factoryName,
            sourceName: resolveSourceName(first.rawJson, first.factoryName),
            warehouseName:
              first.warehouseName ||
              toStringSafe(firstRaw.batchWarehouseName || firstRaw.warehouseName),
            latitude: firstRaw.latitude ?? null,
            longitude: firstRaw.longitude ?? null,
            discountRate: firstRaw.discountRate ?? null,
            profitWithTax: firstRaw.profitWithTax ?? null,
            profitWithoutTax: firstRaw.profitWithoutTax ?? null,
            includeTax: typeof firstRaw.includeTax === "boolean" ? firstRaw.includeTax : undefined,
            rows: rows.map((r) => ({
              spec: r.spec,
              material:
                extractMaterial(asRecord(r.rawJson)?.material) || extractMaterial(r.remark) || null,
              pack: r.pack,
              weightPerMeter: extractWeightFromSpecRange(r.spec) ?? "",
              priceTax: Number(r.basePrice),
            })),
          },
          sourceDefaults
        )
      );
    }

    if (snapshotId) {
      const id = Number(snapshotId);
      if (!Number.isFinite(id) || id <= 0) {
        return NextResponse.json({ ok: false, error: "快照ID无效" }, { status: 400 });
      }

      const snapshot = await prisma.steelSnapshot.findUnique({ where: { id } });
      if (!snapshot) {
        return NextResponse.json({ ok: false, error: "历史快照不存在" }, { status: 404 });
      }

      return NextResponse.json({ ok: true, ...(snapshot.snapshotJson as object) });
    }

    // 模式 1: 获取列表
    if (!factory) {
      const [snapshots, rawRows] = await Promise.all([
        prisma.$queryRaw<LatestSteelSnapshotSummary[]>(Prisma.sql`
          SELECT ss.id, ss.profileType, ss.factory, ss.warehouseName, ss.snapshotJson, ss.createdAt
          FROM steel_snapshot ss
          INNER JOIN (
            SELECT MAX(id) AS id
            FROM steel_snapshot
            GROUP BY profileType, factory
          ) latest ON latest.id = ss.id
          ORDER BY ss.createdAt DESC
        `),
        prisma.dqzsteelRawPrice.findMany({
          where: { productType: { in: STEEL_PROFILE_TYPES } },
          orderBy: { createdAt: "desc" },
          select: {
            batchId: true,
            productType: true,
            factoryName: true,
            warehouseName: true,
            sourceKey: true,
            rawJson: true,
            createdAt: true,
          },
        }),
      ]);

      const factories = Array.from(new Set(snapshots.map((item) => item.factory).filter(Boolean)));
      const profileTypes = Array.from(
        new Set(snapshots.map((item) => item.profileType).filter(Boolean))
      );
      const [suppliers, rules] = await Promise.all([
        factories.length
          ? prisma.supplier.findMany({
              where: { name: { in: factories } },
              select: {
                id: true,
                name: true,
                warehouseName: true,
              },
            })
          : Promise.resolve([]),
        profileTypes.length
          ? prisma.supplierRule.findMany({
              where: {
                productType: { in: profileTypes },
                supplier: { name: { in: factories } },
              },
              select: {
                supplierId: true,
                productType: true,
                discountRateOverride: true,
                profitWithTaxOverride: true,
              },
            })
          : Promise.resolve([]),
      ]);

      const supplierMap = new Map(suppliers.map((item) => [item.name, item]));
      const ruleMap = new Map(
        rules.map((item) => [`${item.supplierId}__${item.productType}`, item] as const)
      );

      const draftMap = new Map<
        string,
        {
          batchId: string;
          productType: string;
          factoryName: string;
          warehouseName: string | null;
          sourceName: string | null;
          importSource: string | null;
          createdAt: Date;
          rowCount: number;
        }
      >();
      const draftBatchIds = Array.from(new Set(rawRows.map((row) => row.batchId).filter(Boolean)));
      const importLogs = draftBatchIds.length
        ? await prisma.importBatchLog.findMany({
            where: { batchId: { in: draftBatchIds } },
            select: { batchId: true, source: true },
          })
        : [];
      const importSourceMap = new Map(importLogs.map((row) => [row.batchId, row.source]));

      for (const r of rawRows) {
        const hit = draftMap.get(r.batchId);
        if (hit) {
          hit.rowCount += 1;
          continue;
        }
        draftMap.set(r.batchId, {
          batchId: r.batchId,
          productType: r.productType,
          factoryName: r.factoryName,
          warehouseName: r.warehouseName,
          sourceName: resolveDraftSourceName(r.rawJson),
          importSource: importSourceMap.get(r.batchId) || null,
          createdAt: r.createdAt,
          rowCount: 1,
        });
      }

      const draftList = Array.from(draftMap.values())
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map((d) => ({
          id: `draft:${d.batchId}`,
          mode: "draft",
          batchId: d.batchId,
          productType: d.productType,
          factory: d.factoryName,
          sourceName: d.sourceName,
          importSource: d.importSource,
          warehouseName: d.warehouseName,
          updatedAt: d.createdAt,
          rowCount: d.rowCount,
        }));

      const publishStateMap = await getMatrixPublishStateMap({
        productTypes: snapshots.map((s) => s.profileType),
        factories: snapshots.map((s) => s.factory),
      });

      const savedList = snapshots.map((s) => {
        const supplier = supplierMap.get(s.factory);
        const rule = supplier ? ruleMap.get(`${supplier.id}__${s.profileType}`) : null;
        return {
          id: `saved:${s.id}`,
          mode: "saved",
          batchId: null,
          rowCount: null,
          productType: s.profileType,
          factory: s.factory,
          sourceName: resolveSourceName(s.snapshotJson, s.factory),
          warehouseName: s.warehouseName || supplier?.warehouseName || null,
          discountRate: rule?.discountRateOverride ?? null,
          profitWithTax: rule?.profitWithTaxOverride ?? null,
          isPublished: getPublishStateFromMap(publishStateMap, s.profileType, s.factory),
          updatedAt: s.createdAt,
        };
      });

      return NextResponse.json({ ok: true, list: [...draftList, ...savedList] });
    }

    if (historyMode) {
      if (!profileType || !factory) {
        return NextResponse.json({ ok: false, error: "缺少参数" }, { status: 400 });
      }

      const historyList = await prisma.steelSnapshot.findMany({
        where: { profileType, factory },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          profileType: true,
          factory: true,
          warehouseName: true,
          createdAt: true,
          snapshotJson: true,
        },
      });

      return NextResponse.json({
        ok: true,
        list: historyList.map((item, index) => {
          const snapshotJson =
            item.snapshotJson && typeof item.snapshotJson === "object"
              ? (item.snapshotJson as Record<string, unknown>)
              : {};
          const rows = Array.isArray(snapshotJson.rows) ? snapshotJson.rows : [];
          return {
            id: item.id,
            productType: item.profileType,
            factory: item.factory,
            sourceName: resolveSourceName(item.snapshotJson, item.factory),
            warehouseName: item.warehouseName,
            createdAt: item.createdAt,
            rowCount: rows.length,
            isLatest: index === 0,
          };
        }),
      });
    }

    // 模式 2: 获取详情
    if (!profileType) {
      return NextResponse.json({ ok: false, error: "缺少 profileType" });
    }

    const snapshot = await prisma.steelSnapshot.findFirst({
      where: { profileType, factory },
      orderBy: { createdAt: "desc" },
    });

    if (snapshot && snapshot.snapshotJson) {
      return NextResponse.json({ ok: true, ...(snapshot.snapshotJson as object) });
    }

    // 兜底查普通表
    const items = await prisma.steelProfilePrice.findMany({
      where: { profileType, factory },
      orderBy: { spec: "asc" },
    });

    return NextResponse.json({
      ok: true,
      items,
    });
  } catch (err) {
    console.error("GET Error:", err);
    return NextResponse.json({ ok: false, error: "获取数据失败" }, { status: 500 });
  }
}

// ==========================================
// PATCH: 上架 / 下架
// ==========================================
export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as LooseRecord | null;
    const profileType = toStringSafe(body?.profileType || body?.productType).trim();
    const factory = toStringSafe(body?.factory).trim();
    const isPublished = Boolean(body?.isPublished);

    if (!profileType || !factory) {
      return NextResponse.json({ ok: false, error: "缺少参数" }, { status: 400 });
    }

    await setMatrixPublishState({ productType: profileType, factory, isPublished });
    scheduleFlatPriceUpsert(profileType, []);
    return NextResponse.json({ ok: true, isPublished });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "服务器错误" },
      { status: 500 }
    );
  }
}

// ==========================================
// DELETE: 删除
// ==========================================
export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const batchId = searchParams.get("batchId");
  const profileType = searchParams.get("profileType");
  const factory = searchParams.get("factory");

  if (batchId) {
    await prisma.$transaction(async (tx) => {
      await tx.dqzsteelRawPrice.deleteMany({ where: { batchId } });
      await tx.importBatchLog.updateMany({
        where: { batchId, source: { in: ["dqzsteel_raw", "excel_raw"] } },
        data: { source: "dqzsteel_deleted" },
      });
    });
    return NextResponse.json({ ok: true });
  }

  if (!profileType || !factory) return NextResponse.json({ ok: false });

  await prisma.$transaction(async (tx) => {
    await tx.steelProfilePrice.deleteMany({ where: { profileType, factory } });
    await tx.steelSnapshot.deleteMany({ where: { profileType, factory } });
    const supplier = await tx.supplier.findFirst({ where: { name: factory } });
    if (supplier) {
      await tx.supplierRule.deleteMany({
        where: { supplierId: supplier.id, productType: profileType },
      });
    }
  });
  scheduleFlatPriceUpsert(profileType, []);
  return NextResponse.json({ ok: true });
}
