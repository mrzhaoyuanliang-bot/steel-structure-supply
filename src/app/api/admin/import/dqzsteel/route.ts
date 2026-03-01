import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { dqzsteelProductMap } from "@/lib/importers/dqzsteelProductMap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LooseRecord = Record<string, unknown>;

const ALLOW_ORIGIN = "*";

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOW_ORIGIN,
    "Access-Control-Allow-Methods": "POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,X-Admin-Import-Token",
  };
}

function jsonWithCors(data: unknown, init?: number | ResponseInit) {
  const res = NextResponse.json(data, init as ResponseInit);
  const headers = corsHeaders();
  Object.entries(headers).forEach(([k, v]) => res.headers.set(k, v));
  return res;
}

function asRecord(v: unknown): LooseRecord {
  return v && typeof v === "object" ? (v as LooseRecord) : {};
}

function toStr(v: unknown): string {
  return String(v ?? "").trim();
}

function toNum(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : null;
}

function normalizeSpec(spec: string) {
  return spec.replace(/[×xX]/g, "*").replace(/\s+/g, "").trim();
}

function buildSourceKey(factoryId: string | null, factoryName: string) {
  const idPart = toStr(factoryId) || "unknown";
  const namePart = toStr(factoryName) || "unknown";
  return `DQZ:${idPart}:${namePart}`.slice(0, 120);
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(),
  });
}

export async function POST(req: NextRequest) {
  try {
    const expectedToken = toStr(process.env.ADMIN_IMPORT_TOKEN);
    if (!expectedToken) {
      return jsonWithCors({ ok: false, msg: "服务端未配置 ADMIN_IMPORT_TOKEN" }, { status: 500 });
    }

    const requestToken = toStr(req.headers.get("x-admin-import-token"));
    if (!requestToken || requestToken !== expectedToken) {
      return jsonWithCors({ ok: false, msg: "导入令牌无效" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const bodyRecord = asRecord(body);

    const rowsRaw = Array.isArray(bodyRecord.rows)
      ? bodyRecord.rows
      : Array.isArray(body)
        ? (body as unknown[])
        : [];

    if (!Array.isArray(rowsRaw) || rowsRaw.length === 0) {
      return jsonWithCors({ ok: false, msg: "没有可导入的数据行" }, { status: 400 });
    }

    const batchFactoryName = toStr(bodyRecord.factoryName) || null;
    const batchFactoryId = toStr(bodyRecord.factoryId) || null;
    const batchId = crypto.randomUUID();

    let created = 0;
    let skipped = 0;
    const errors: Array<{ index: number; spec?: string; reason: string }> = [];
    const rawRows: Prisma.DqzsteelRawPriceCreateManyInput[] = [];

    for (let i = 0; i < rowsRaw.length; i += 1) {
      const rowRaw = asRecord(rowsRaw[i]);

      const dqzProductName = toStr(rowRaw.dqzProductName);
      const mappedProductType = dqzsteelProductMap[dqzProductName] || "";
      if (!mappedProductType) {
        skipped += 1;
        errors.push({ index: i, spec: toStr(rowRaw.spec), reason: `未配置品类映射: ${dqzProductName}` });
        continue;
      }

      const spec = normalizeSpec(toStr(rowRaw.spec));
      if (!spec) {
        skipped += 1;
        errors.push({ index: i, reason: "规格为空" });
        continue;
      }

      const basePrice = toNum(rowRaw.basePrice);
      if (basePrice == null || basePrice <= 0) {
        skipped += 1;
        errors.push({ index: i, spec, reason: "basePrice 无效" });
        continue;
      }

      const factoryName = toStr(rowRaw.factoryName) || batchFactoryName || "";
      const factoryId = toStr(rowRaw.factoryId) || batchFactoryId || null;
      if (!factoryName) {
        skipped += 1;
        errors.push({ index: i, spec, reason: "厂家信息为空" });
        continue;
      }

      const sourceKey = buildSourceKey(factoryId, factoryName);
      const warehouseName = toStr(rowRaw.warehouseName) || null;

      rawRows.push({
        batchId,
        factoryId,
        factoryName,
        sourceKey,
        productType: mappedProductType,
        dqzProductName,
        spec,
        basePrice,
        finalPriceTax: null,
        finalPriceNet: null,
        priceYesterday: toNum(rowRaw.priceYesterday),
        pack: toStr(rowRaw.pack) || null,
        remark: toStr(rowRaw.remark) || null,
        dqzUpdatedAt: toStr(rowRaw.updatedAt) || null,
        warehouseName,
        rawJson: rowRaw as Prisma.InputJsonValue,
        createdAt: new Date(),
      });

      created += 1;
    }

    if (rawRows.length === 0) {
      return jsonWithCors({ ok: false, msg: "没有可导入的有效数据", skipped, errors }, { status: 400 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.dqzsteelRawPrice.createMany({ data: rawRows });
      await tx.importBatchLog.create({
        data: {
          batchId,
          source: "dqzsteel_raw",
          payloadCount: rowsRaw.length,
          createdCount: created,
          updatedCount: 0,
          skippedCount: skipped,
          errorCount: errors.length,
          createdAt: new Date(),
        },
      });
    });

    return jsonWithCors({
      ok: true,
      mode: "draft",
      batchId,
      created,
      updated: 0,
      skipped,
      errors,
      msg: "已保存为待审核草稿，请到管类矩阵页面编辑并保存入库",
    });
  } catch (err) {
    return jsonWithCors(
      {
        ok: false,
        msg: err instanceof Error ? err.message : "导入失败",
      },
      { status: 500 }
    );
  }
}
