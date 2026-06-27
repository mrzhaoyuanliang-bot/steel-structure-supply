import { NextResponse, NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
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

type PipeMatrixPayloadRow = {
  specRaw?: string;
  spec?: string;
  material?: string;
  pack?: string;
  side?: number | string;
  thickness?: number | string;
  priceTax?: number | string;
};

export const runtime = "nodejs";

const PIPE_PRODUCT_TYPES = [
  "galvanized_square_rect_pipe",
  "strip_galvanized_square_rect_pipe",
  "square_rect_pipe",
  "zam_square_rect_pipe",
  "pipe_black",
  "pipe_gi",
  "strip_galvanized_round_pipe",
  "zam_round_pipe",
  "spiral_weld_pipe",
];

type LooseRecord = Record<string, unknown>;

type LatestPipeSnapshotSummary = {
  productType: string;
  factory: string;
  snapshotJson: Prisma.JsonValue | null;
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

const extractTailThickness = (specRaw: unknown): number => {
  const s = toStringSafe(specRaw, "").trim().replace(/[×xX]/g, "*");
  if (!s) return 0;
  const segs = s
    .split("*")
    .map((x) => x.trim())
    .filter(Boolean);
  if (!segs.length) return 0;
  const tail = Number(segs[segs.length - 1]);
  return Number.isFinite(tail) ? tail : 0;
};

/* ======================================================
   POST：保存管类矩阵 (含复杂计算逻辑)
====================================================== */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const bodyRecord = asRecord(body) || {};

    const {
      productType,
      factory,
      warehouseName,
      latitude,
      longitude,
      discountRate,
      profitWithTax,
      profitWithoutTax,
      includeTax,
      draftBatchId,
      rows,
    } = bodyRecord;

    const productTypeStr = toStringSafe(productType).trim();
    const factoryStr = toStringSafe(factory).trim();
    const warehouseNameStr = toStringSafe(warehouseName).trim();
    const warehouseNameValue = warehouseNameStr || null;
    const rowsList = Array.isArray(rows) ? (rows as PipeMatrixPayloadRow[]) : null;
    const draftBatchIdStr = toStringSafe(draftBatchId).trim();

    if (!productTypeStr || !factoryStr || !rowsList) {
      return NextResponse.json({ ok: false, error: "缺少必要字段" }, { status: 400 });
    }
    if (rowsList.length === 0) {
      return NextResponse.json({ ok: false, error: "请至少提交一条有效价格数据" }, { status: 400 });
    }

    const lat = latitude ? toNumber(latitude) : null;
    const lng = longitude ? toNumber(longitude) : null;

    const taxRate = discountRate ? toNumber(discountRate) : 0.08;
    const profitTax = profitWithTax ? toNumber(profitWithTax) : 0;
    const profitNoTax = profitWithoutTax ? toNumber(profitWithoutTax) : 0;
    const isInputTaxIncluded = includeTax !== false;

    console.log(`[PipeMatrix] 正在保存: ${factoryStr}, 进价含税=${isInputTaxIncluded}`);

    await prisma.$transaction(async (tx) => {
      // A. 维护供应商
      let supplier = await tx.supplier.findFirst({ where: { name: factoryStr } });
      if (!supplier) {
        supplier = await tx.supplier.create({
          data: {
            name: factoryStr,
            shortName: factoryStr,
            warehouseName: warehouseNameValue,
            latitude: lat,
            longitude: lng,
            isActive: true,
          },
        });
      } else {
        await tx.supplier.update({
          where: { id: supplier.id },
          data: { warehouseName: warehouseNameValue, latitude: lat, longitude: lng },
        });
      }

      // B. 维护规则
      await tx.supplierRule.upsert({
        where: {
          supplierId_productType: { supplierId: supplier.id, productType: productTypeStr },
        },
        update: {
          discountRateOverride: taxRate,
          profitWithTaxOverride: profitTax,
          profitWithoutTaxOverride: profitNoTax,
        },
        create: {
          supplierId: supplier.id,
          productType: productTypeStr,
          discountRateOverride: taxRate,
          profitWithTaxOverride: profitTax,
          profitWithoutTaxOverride: profitNoTax,
        },
      });

      // C. 删除旧数据
      await tx.pipeMatrix.deleteMany({
        where: { productType: productTypeStr, factory: factoryStr },
      });

      // D. 准备新数据
      const matrixRows = rowsList.flatMap((row) => {
        const rowRecord = asRecord(row) || {};
        const specRaw = toStringSafe(rowRecord.spec ?? rowRecord.specRaw, "");
        const specStr = specRaw.replace("×", "x");
        const sideFromPayload = toNumber(rowRecord.side, Number.NaN);
        const sideVal = Number.isFinite(sideFromPayload)
          ? sideFromPayload
          : parseFloat(specStr.split(/x|\*/)[0]);
        const thicknessVal = toNumber(rowRecord.thickness, Number.NaN);
        const inputPrice = toNumber(rowRecord.priceTax);
        if (
          !Number.isFinite(sideVal) ||
          sideVal <= 0 ||
          !Number.isFinite(thicknessVal) ||
          thicknessVal <= 0 ||
          inputPrice <= 0
        ) {
          return [];
        }
        const priceResult = computePriceByEngine({
          productType: productTypeStr,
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
          productType: productTypeStr,
          factory: factoryStr,
          specRaw,
          material:
            extractMaterial(rowRecord.material) ||
            extractMaterial(rowRecord.remark) ||
            extractMaterial(asRecord(rowRecord.rawJson)?.material) ||
            extractMaterial(asRecord(rowRecord.rawJson)?.remark) ||
            null,
          pack: normalizePack(rowRecord.pack) || normalizePack(asRecord(rowRecord.rawJson)?.pack),
          side: sideVal,
          thickness: thicknessVal,
          priceTax: priceResult.finalTaxIncluded,
          priceNet: priceResult.finalNet,
          supplierId: supplier!.id,
          warehouseName: warehouseNameStr,
          latitude: lat,
          longitude: lng,
        };
      });

      if (matrixRows.length === 0) {
        throw new Error("请至少提交一条有效价格数据");
      }

      const dbRows = matrixRows.map((row) => {
        const plainRow = { ...row };
        return plainRow;
      });

      if (dbRows.length > 0) {
        await tx.pipeMatrix.createMany({ data: dbRows });
      }

      // E. 保存快照
      const snapshotPayload = {
        ...bodyRecord,
        calculatedRows: matrixRows,
      } as Prisma.InputJsonValue;

      await tx.pipeSnapshot.create({
        data: {
          productType: productTypeStr,
          factory: factoryStr,
          warehouseName: warehouseNameValue,
          latitude: lat || null,
          longitude: lng || null,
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
            updatedCount: matrixRows.length,
          },
        });
      }
    });

    scheduleFlatPriceUpsert(productTypeStr, []);
    return NextResponse.json({ ok: true, message: "保存并计算成功" });
  } catch (err) {
    console.error("❌ 保存失败:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "服务器错误" },
      { status: 500 }
    );
  }
}

/* ======================================================
   GET：读取数据
====================================================== */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const batchId = searchParams.get("batchId");
    const snapshotId = searchParams.get("snapshotId");
    const historyMode = searchParams.get("history") === "1";
    const productType = searchParams.get("productType");
    const factory = searchParams.get("factory");

    if (batchId) {
      const rows = await prisma.dqzsteelRawPrice.findMany({
        where: { batchId, productType: { in: PIPE_PRODUCT_TYPES } },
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
      const details = applySourceDefaultsToDraft(
        {
          mode: "draft",
          draftBatchId: batchId,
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
            specRaw: r.spec,
            material:
              extractMaterial(asRecord(r.rawJson)?.material) || extractMaterial(r.remark) || null,
            pack: r.pack,
            thickness: extractTailThickness(r.spec),
            priceTax: Number(r.basePrice),
          })),
          rawRows: rows.map((r) => ({
            spec: r.spec,
            specRaw: r.spec,
            material:
              extractMaterial(asRecord(r.rawJson)?.material) || extractMaterial(r.remark) || null,
            thickness: extractTailThickness(r.spec),
            priceTax: Number(r.basePrice),
            dqzUpdatedAt: r.dqzUpdatedAt,
            pack: r.pack,
            remark: r.remark,
          })),
        },
        sourceDefaults
      );
      return NextResponse.json({ ok: true, data: details });
    }

    if (snapshotId) {
      const id = Number(snapshotId);
      if (!Number.isFinite(id) || id <= 0) {
        return NextResponse.json({ ok: false, error: "快照ID无效" }, { status: 400 });
      }

      const snapshot = await prisma.pipeSnapshot.findUnique({ where: { id } });
      if (!snapshot) {
        return NextResponse.json({ ok: false, error: "历史快照不存在" }, { status: 404 });
      }
      return NextResponse.json({ ok: true, data: snapshot.snapshotJson });
    }

    // 1. 列表模式
    if (!productType && !factory) {
      const [rules, rawRows, snapshots] = await Promise.all([
        prisma.supplierRule.findMany({
          where: {
            productType: { in: PIPE_PRODUCT_TYPES },
          },
          select: {
            id: true,
            productType: true,
            discountRateOverride: true,
            profitWithTaxOverride: true,
            updatedAt: true,
            supplier: {
              select: {
                name: true,
                warehouseName: true,
              },
            },
          },
          orderBy: { updatedAt: "desc" },
        }),
        prisma.dqzsteelRawPrice.findMany({
          where: { productType: { in: PIPE_PRODUCT_TYPES } },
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
        prisma.$queryRaw<LatestPipeSnapshotSummary[]>(Prisma.sql`
          SELECT ps.productType, ps.factory, ps.snapshotJson
          FROM pipe_snapshot ps
          INNER JOIN (
            SELECT MAX(id) AS id
            FROM pipe_snapshot
            WHERE productType IN (${Prisma.join(PIPE_PRODUCT_TYPES)})
            GROUP BY productType, factory
          ) latest ON latest.id = ps.id
        `),
      ]);

      const draftMap = new Map<
        string,
        {
          batchId: string;
          productType: string;
          factoryName: string;
          sourceName: string | null;
          importSource: string | null;
          warehouseName: string | null;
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
          sourceName: resolveDraftSourceName(r.rawJson),
          importSource: importSourceMap.get(r.batchId) || null,
          warehouseName: r.warehouseName,
          createdAt: r.createdAt,
          rowCount: 1,
        });
      }

      const latestSnapshotSourceMap = new Map<string, string | null>();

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
          discountRate: null,
          profitWithTax: null,
          updatedAt: d.createdAt,
          rowCount: d.rowCount,
        }));

      for (const snapshot of snapshots) {
        const key = `${snapshot.productType}__${snapshot.factory}`;
        if (!latestSnapshotSourceMap.has(key)) {
          latestSnapshotSourceMap.set(
            key,
            resolveSourceName(snapshot.snapshotJson, snapshot.factory)
          );
        }
      }
      const publishStateMap = await getMatrixPublishStateMap({
        productTypes: rules.map((r) => r.productType),
        factories: rules.map((r) => r.supplier.name),
      });

      return NextResponse.json({
        ok: true,
        list: [
          ...draftList,
          ...rules.map((r) => ({
            id: `saved:${r.id}`,
            mode: "saved",
            batchId: null,
            rowCount: null,
            productType: r.productType,
            factory: r.supplier.name,
            sourceName: latestSnapshotSourceMap.get(`${r.productType}__${r.supplier.name}`) || null,
            warehouseName: r.supplier.warehouseName,
            discountRate: r.discountRateOverride,
            profitWithTax: r.profitWithTaxOverride,
            isPublished: getPublishStateFromMap(publishStateMap, r.productType, r.supplier.name),
            updatedAt: r.updatedAt,
          })),
        ],
      });
    }

    if (historyMode) {
      if (!productType || !factory) {
        return NextResponse.json({ ok: false, error: "缺少参数" }, { status: 400 });
      }

      const historyList = await prisma.pipeSnapshot.findMany({
        where: {
          productType,
          factory,
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          productType: true,
          factory: true,
          warehouseName: true,
          createdAt: true,
          snapshotJson: true,
        },
      });

      return NextResponse.json({
        ok: true,
        list: historyList.map((item, index) => {
          const jsonRecord = asRecord(item.snapshotJson) || {};
          const calculatedRows = Array.isArray(jsonRecord.calculatedRows)
            ? jsonRecord.calculatedRows
            : [];
          return {
            id: item.id,
            productType: item.productType,
            factory: item.factory,
            sourceName: resolveSourceName(item.snapshotJson, item.factory),
            warehouseName: item.warehouseName,
            createdAt: item.createdAt,
            rowCount: calculatedRows.length,
            isLatest: index === 0,
          };
        }),
      });
    }

    // 2. 详情模式
    if (!productType || !factory) {
      return NextResponse.json({ ok: false, error: "缺少参数" }, { status: 400 });
    }

    const snapshot = await prisma.pipeSnapshot.findFirst({
      where: {
        productType: productType,
        factory: factory,
      },
      orderBy: { createdAt: "desc" },
    });

    if (snapshot && snapshot.snapshotJson) {
      return NextResponse.json({ ok: true, data: snapshot.snapshotJson });
    }

    return NextResponse.json({ ok: true, data: null });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "服务器错误" },
      { status: 500 }
    );
  }
}

/* ======================================================
   PATCH：上架 / 下架配置
====================================================== */
export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as LooseRecord | null;
    const productType = toStringSafe(body?.productType).trim();
    const factory = toStringSafe(body?.factory).trim();
    const isPublished = Boolean(body?.isPublished);

    if (!productType || !factory) {
      return NextResponse.json({ ok: false, error: "缺少参数" }, { status: 400 });
    }

    await setMatrixPublishState({ productType, factory, isPublished });
    scheduleFlatPriceUpsert(productType, []);
    return NextResponse.json({ ok: true, isPublished });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "服务器错误" },
      { status: 500 }
    );
  }
}

/* ======================================================
   DELETE：删除配置
====================================================== */
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const batchId = searchParams.get("batchId");
    const productType = searchParams.get("productType");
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

    if (!productType || !factory) {
      return NextResponse.json({ ok: false, error: "缺少参数" }, { status: 400 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.pipeMatrix.deleteMany({ where: { productType, factory } });
      await tx.pipeSnapshot.deleteMany({ where: { productType, factory } });

      const supplier = await tx.supplier.findFirst({ where: { name: factory } });
      if (supplier) {
        await tx.supplierRule.deleteMany({
          where: { supplierId: supplier.id, productType },
        });
      }
    });

    scheduleFlatPriceUpsert(productType, []);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "服务器错误" },
      { status: 500 }
    );
  }
}
