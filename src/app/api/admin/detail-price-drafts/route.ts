import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { buildRowKey } from "@/lib/pricing/unifiedSnapshot";
import { PRODUCT_CATALOG_MAP, isBasePriceProduct } from "@/lib/productCatalog";
import { computePriceByEngine } from "@/lib/pricing/priceEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord =>
  value && typeof value === "object" ? (value as LooseRecord) : {};

function toStr(value: unknown) {
  return String(value ?? "").trim();
}

function toNum(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(String(value).replace(/[,\s]/g, "").trim());
  return Number.isFinite(n) ? n : null;
}

function json(data: unknown, init?: ResponseInit) {
  const res = NextResponse.json(data, init);
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
  return res;
}

function buildExcelDetailSourceKey(factory: string) {
  return `EXCEL_DETAIL:${toStr(factory)}`.slice(0, 120);
}

function calculateDetailPrice(params: {
  productType: string;
  spec: string;
  thickness: string;
  width: string;
  material: string;
  rawPrice: number | null;
  includeTax: boolean;
  discountRate: number | null;
  profitWithTax: number | null;
  profitWithoutTax: number | null;
}) {
  const out = computePriceByEngine({
    productType: params.productType,
    spec: {
      thickness: params.thickness,
      width: params.width,
      material: params.material,
    },
    base: {
      basePrice: params.rawPrice ?? 0,
      includeTax: params.includeTax,
      discountRate: params.discountRate ?? 0.08,
      profitWithTax: params.profitWithTax ?? 0,
      profitWithoutTax: params.profitWithoutTax ?? 0,
    },
    rules: [],
  });

  return {
    priceTax: out.finalTaxIncluded,
    priceNet: out.finalNet,
    rawTaxIncluded: out.rawTaxIncluded,
    rawNet: out.rawNet,
  };
}

function isBlockingIssue(issue: string) {
  if (!issue) return false;
  return issue
    .split("；")
    .filter(Boolean)
    .some((item) => item !== "线上已有同来源报价");
}

function serializeRow(row: {
  id: bigint;
  batchId: string;
  factoryName: string;
  sourceKey: string | null;
  productType: string;
  dqzProductName: string;
  spec: string;
  basePrice: Prisma.Decimal;
  finalPriceTax: Prisma.Decimal | null;
  finalPriceNet: Prisma.Decimal | null;
  pack: string | null;
  remark: string | null;
  dqzUpdatedAt: string | null;
  warehouseName: string | null;
  rawJson: Prisma.JsonValue | null;
  createdAt: Date;
}) {
  const raw = asRecord(row.rawJson);
  const rawPrice = toNum(row.basePrice);
  const material = toStr(raw.material).toUpperCase();
  const thickness = toStr(raw.thickness);
  const width = toStr(raw.width);
  const latitude = toNum(raw.latitude);
  const longitude = toNum(raw.longitude);
  const includeTax = raw.includeTax !== false;
  const discountRate = toNum(raw.discountRate);
  const profitWithTax = toNum(raw.profitWithTax);
  const profitWithoutTax = toNum(raw.profitWithoutTax);
  const calculated = calculateDetailPrice({
    productType: row.productType,
    spec: row.spec,
    thickness,
    width,
    material,
    rawPrice,
    includeTax,
    discountRate,
    profitWithTax,
    profitWithoutTax,
  });
  const deleted = toStr(raw.auditStatus) === "deleted";

  return {
    id: row.id.toString(),
    batchId: row.batchId,
    productType: row.productType,
    productLabel: PRODUCT_CATALOG_MAP[row.productType]?.label || row.dqzProductName,
    sourceName: toStr(raw.sourceName) || row.factoryName,
    sourceKey: row.sourceKey || buildExcelDetailSourceKey(row.factoryName),
    spec: row.spec,
    thickness,
    width,
    material,
    rawPrice,
    priceTax: calculated.priceTax,
    priceNet: calculated.priceNet,
    rawTaxIncluded: calculated.rawTaxIncluded,
    rawNet: calculated.rawNet,
    warehouseName: row.warehouseName || "",
    latitude,
    longitude,
    includeTax,
    discountRate,
    profitWithTax,
    profitWithoutTax,
    pack: row.pack || "",
    remark: row.remark || "",
    updatedAt: row.dqzUpdatedAt || "",
    rowIndex: Number(raw.rowIndex || 0) || null,
    deleted,
    rawJson: raw,
    createdAt: row.createdAt.toISOString(),
  };
}

function validateRows(rows: ReturnType<typeof serializeRow>[], onlineKeys: Set<string>) {
  const seen = new Map<string, number>();

  return rows.map((row) => {
    const reasons: string[] = [];
    const key = `${row.productType}|${row.spec}|${row.thickness}|${row.material}|${row.sourceName}`;

    if (!row.spec) reasons.push("规格为空");
    if (!row.thickness && !row.width) reasons.push("厚度/宽度缺失");
    if (row.rawPrice == null || row.rawPrice <= 0) {
      reasons.push("价格无效");
    }
    if (!row.sourceName) reasons.push("厂家为空");
    if (seen.has(key)) reasons.push("批次内重复");
    seen.set(key, (seen.get(key) || 0) + 1);

    const flatKey = buildRowKey({
      productType: row.productType,
      spec: row.spec,
      thickness: row.thickness,
      material: row.material,
    });
    const hasOnlineConflict = onlineKeys.has(`${row.sourceKey}|${flatKey}`);
    if (hasOnlineConflict) reasons.push("线上已有同来源报价");

    return {
      ...row,
      rowKey: flatKey,
      status: row.deleted ? "deleted" : reasons.length ? "warning" : "valid",
      issue: row.deleted ? "已删除" : reasons.join("；"),
      canApply: !row.deleted && !isBlockingIssue(reasons.join("；")),
    };
  });
}

async function loadBatch(batchId: string) {
  const [batch, rows] = await Promise.all([
    prisma.importBatchLog.findUnique({ where: { batchId } }),
    prisma.dqzsteelRawPrice.findMany({ where: { batchId }, orderBy: { id: "asc" } }),
  ]);

  if (!batch) return null;

  const serialized = rows.map(serializeRow);
  const first = serialized[0];
  const sourceKeys = Array.from(new Set(serialized.map((r) => r.sourceKey).filter(Boolean)));
  const productTypes = Array.from(new Set(serialized.map((r) => r.productType).filter(Boolean)));
  const onlineRows = sourceKeys.length
    ? await prisma.productpriceflat.findMany({
        where: {
          sourceKey: { in: sourceKeys },
          productType: { in: productTypes },
        },
        select: {
          sourceKey: true,
          key: true,
        },
      })
    : [];
  const onlineKeys = new Set(
    onlineRows.map((r) => `${toStr(r.sourceKey)}|${toStr(r.key)}`).filter((x) => !x.endsWith("|"))
  );
  const reviewedRows = validateRows(serialized, onlineKeys);

  const validCount = reviewedRows.filter((r) => r.status === "valid").length;
  const warningCount = reviewedRows.filter((r) => r.status === "warning").length;
  const deletedCount = reviewedRows.filter((r) => r.status === "deleted").length;

  return {
    batch: {
      batchId,
      source: batch.source,
      productType: first?.productType || "",
      productLabel: first?.productLabel || "",
      sourceName: first?.sourceName || "",
      warehouseName: first?.warehouseName || "",
      priceMode: "明细导入",
      includeTaxLabel: first?.includeTax === false ? "进价未含税" : "进价已含税",
      latitude: first?.latitude ?? null,
      longitude: first?.longitude ?? null,
      discountRate: first?.discountRate ?? null,
      profitWithTax: first?.profitWithTax ?? null,
      profitWithoutTax: first?.profitWithoutTax ?? null,
      createdAt: batch.createdAt.toISOString(),
      totalCount: rows.length,
      validCount,
      warningCount,
      deletedCount,
    },
    rows: reviewedRows,
  };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const batchId = toStr(searchParams.get("batchId"));

    if (batchId) {
      const detail = await loadBatch(batchId);
      if (!detail) return json({ ok: false, error: "批次不存在" }, { status: 404 });
      return json({ ok: true, ...detail });
    }

    const logs = await prisma.importBatchLog.findMany({
      where: {
        source: { in: ["excel_detail_raw", "excel_detail_applied", "excel_detail_rejected"] },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const batchIds = logs.map((x) => x.batchId);
    const rows = batchIds.length
      ? await prisma.dqzsteelRawPrice.findMany({
          where: { batchId: { in: batchIds } },
          orderBy: { id: "asc" },
        })
      : [];

    const rowsByBatch = new Map<string, ReturnType<typeof serializeRow>[]>();
    for (const row of rows) {
      const item = serializeRow(row);
      if (!rowsByBatch.has(item.batchId)) rowsByBatch.set(item.batchId, []);
      rowsByBatch.get(item.batchId)!.push(item);
    }

    const items = logs.map((log) => {
      const batchRows = rowsByBatch.get(log.batchId) || [];
      const first = batchRows[0];
      return {
        batchId: log.batchId,
        source: log.source,
        status:
          log.source === "excel_detail_applied"
            ? "已入库"
            : log.source === "excel_detail_rejected"
              ? "已驳回"
              : "待审核",
        productType: first?.productType || "",
        productLabel: first?.productLabel || "",
        sourceName: first?.sourceName || "",
        warehouseName: first?.warehouseName || "",
        totalCount: log.payloadCount,
        validCount: log.createdCount,
        warningCount: log.errorCount,
        createdAt: log.createdAt.toISOString(),
      };
    });

    return json({ ok: true, items });
  } catch (err) {
    console.error("detail-price-drafts GET error:", err);
    return json(
      { ok: false, error: err instanceof Error ? err.message : "读取失败" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const batchId = toStr(body.batchId);
    const rows = Array.isArray(body.rows) ? body.rows : [];
    if (!batchId) return json({ ok: false, error: "缺少 batchId" }, { status: 400 });

    await prisma.$transaction(async (tx) => {
      for (const rawRow of rows) {
        const row = asRecord(rawRow);
        const id = BigInt(toStr(row.id));
        const rawJson = asRecord(row.rawJson);
        const sourceName = toStr(row.sourceName);
        await tx.dqzsteelRawPrice.update({
          where: { id },
          data: {
            factoryName: sourceName,
            sourceKey: buildExcelDetailSourceKey(sourceName),
            spec: toStr(row.spec),
            basePrice: new Prisma.Decimal(toNum(row.rawPrice) ?? 0),
            finalPriceTax: null,
            finalPriceNet: null,
            warehouseName: toStr(row.warehouseName) || null,
            pack: toStr(row.pack) || null,
            remark: toStr(row.remark) || null,
            rawJson: {
              ...rawJson,
              thickness: toStr(row.thickness) || null,
              width: toStr(row.width) || null,
              material: toStr(row.material).toUpperCase() || null,
              sourceName,
              includeTax: row.includeTax !== false,
              discountRate: toNum(row.discountRate),
              profitWithTax: toNum(row.profitWithTax),
              profitWithoutTax: toNum(row.profitWithoutTax),
              auditStatus: row.deleted ? "deleted" : "active",
            } as Prisma.InputJsonValue,
          },
        });
      }
    });

    return json({ ok: true });
  } catch (err) {
    console.error("detail-price-drafts PATCH error:", err);
    return json(
      { ok: false, error: err instanceof Error ? err.message : "保存失败" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const action = toStr(body.action);
    const batchId = toStr(body.batchId);
    if (!batchId) return json({ ok: false, error: "缺少 batchId" }, { status: 400 });

    if (action === "reject") {
      await prisma.importBatchLog.update({
        where: { batchId },
        data: { source: "excel_detail_rejected" },
      });
      return json({ ok: true });
    }

    if (action !== "apply") {
      return json({ ok: false, error: "无效操作" }, { status: 400 });
    }

    const detail = await loadBatch(batchId);
    if (!detail) return json({ ok: false, error: "批次不存在" }, { status: 404 });
    const rows = detail.rows.filter((row) => row.status !== "deleted");
    const invalid = rows.filter((row) => !row.canApply);
    if (invalid.length > 0) {
      return json(
        { ok: false, error: `存在 ${invalid.length} 条无效明细，不能入库` },
        { status: 400 }
      );
    }

    const productTypes = Array.from(new Set(rows.map((r) => r.productType)));
    if (productTypes.some((pt) => !isBasePriceProduct(pt))) {
      return json({ ok: false, error: "批次包含非基础价类品种" }, { status: 400 });
    }

    const sourceKeys = Array.from(new Set(rows.map((r) => r.sourceKey)));
    await prisma.$transaction(async (tx) => {
      for (const productType of productTypes) {
        await tx.productpriceflat.deleteMany({
          where: {
            productType,
            sourceKey: { in: sourceKeys },
            sourceTable: "excel_detail",
          },
        });
      }

      await tx.productpriceflat.createMany({
        data: rows.map((row) => ({
          productType: row.productType,
          spec: row.spec,
          thickness: row.thickness || null,
          material: row.material || null,
          pack: row.pack || null,
          priceTax: row.priceTax,
          priceNet: row.priceNet,
          unit: "吨",
          warehouseName: row.warehouseName || null,
          latitude: row.latitude,
          longitude: row.longitude,
          sourceType: "EXCEL_DETAIL",
          sourceKey: row.sourceKey,
          sourceName: row.sourceName,
          sourceTable: "excel_detail",
          key: row.rowKey,
          updatedAt: new Date(),
        })),
      });

      await tx.importBatchLog.update({
        where: { batchId },
        data: {
          source: "excel_detail_applied",
          updatedCount: rows.length,
          errorCount: detail.rows.filter((row) => row.status === "warning").length,
        },
      });
    });

    return json({ ok: true, count: rows.length });
  } catch (err) {
    console.error("detail-price-drafts POST error:", err);
    return json(
      { ok: false, error: err instanceof Error ? err.message : "入库失败" },
      { status: 500 }
    );
  }
}
