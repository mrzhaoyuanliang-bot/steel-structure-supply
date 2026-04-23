import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { resolveDqzsteelProductCodeWithSpec } from "@/lib/importers/dqzsteelProductMap";
import {
  normalizeDqzsteelImportSpec,
  normalizeDqzsteelRawSpec,
} from "@/lib/importers/dqzsteelSpec";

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
  const n =
    typeof v === "number"
      ? v
      : Number(
          String(v ?? "")
            .replace(/,/g, "")
            .trim()
        );
  return Number.isFinite(n) ? n : null;
}

function extractMaterial(input: unknown): string | null {
  const text = toStr(input);
  if (!text) return null;
  if (/^[A-Za-z][A-Za-z0-9/.-]{1,31}$/.test(text)) {
    return text.toUpperCase();
  }
  const match = text.match(/材质[:：]?\s*([A-Za-z0-9]+(?:\/[A-Za-z0-9]+)?)/i);
  if (!match) return null;
  const material = toStr(match[1]).toUpperCase();
  return material || null;
}

function buildSourceKey(factoryId: string | null, factoryName: string) {
  const idPart = toStr(factoryId) || "unknown";
  const namePart = toStr(factoryName) || "unknown";
  return `DQZ:${idPart}:${namePart}`.slice(0, 120);
}

function normalizeUrl(value: string | null | undefined) {
  const raw = toStr(value);
  if (!raw) return "";
  try {
    const url = new URL(raw);
    url.hash = "";
    return url.toString();
  } catch {
    return raw;
  }
}

type SourceConfigLite = {
  id: bigint;
  name: string;
  url: string;
  factoryId: string | null;
  factoryName: string | null;
  productTypeHint: string | null;
  productTypes: Array<{ productType: string }>;
  warehouseName: string | null;
};

const PRODUCT_TYPE_HINT_ALIASES: Record<string, string> = {
  angle_steel: "angle_steel",
  angle_steel_gi: "angle_steel_gi",
  gi_angle: "angle_steel_gi",
  u_steel: "u_steel",
  channel_steel: "u_steel",
  u_steel_gi: "u_steel_gi",
  gi_channel: "u_steel_gi",
  h_steel: "h_steel",
  h_beam: "h_steel",
  i_beam: "i_beam",
  i_beam_gi: "i_beam_gi",
  i_gi_steel: "i_beam_gi",
  flat_bar: "flat_bar",
  flat_hot_steel: "flat_hot_steel",
  flat_gi_steel: "flat_gi_steel",
  round_steel: "round_steel",
  round_gi_steel: "round_gi_steel",
};

function normalizeProductTypeHint(value: string) {
  const key = toStr(value).toLowerCase();
  return PRODUCT_TYPE_HINT_ALIASES[key] || null;
}

function normalizeSourceProductTypes(
  source: Pick<SourceConfigLite, "productTypeHint" | "productTypes">
) {
  const productTypes = Array.from(
    new Set(
      [
        ...source.productTypes.map((entry) => normalizeProductTypeHint(toStr(entry.productType))),
        normalizeProductTypeHint(toStr(source.productTypeHint)),
      ].filter((value): value is string => Boolean(value))
    )
  );
  return productTypes;
}

function matchSourceConfig(
  configs: SourceConfigLite[],
  params: { sourceUrl: string; factoryId: string | null; factoryName: string }
) {
  const normalizedUrl = normalizeUrl(params.sourceUrl);
  const normalizedFactoryId = toStr(params.factoryId);
  const normalizedFactoryName = toStr(params.factoryName);

  return (
    configs.find((item) => normalizedUrl && normalizeUrl(item.url) === normalizedUrl) ||
    configs.find(
      (item) =>
        normalizedFactoryId &&
        toStr(item.factoryId) &&
        toStr(item.factoryId) === normalizedFactoryId
    ) ||
    configs.find(
      (item) =>
        normalizedFactoryName &&
        toStr(item.factoryName) &&
        toStr(item.factoryName) === normalizedFactoryName
    ) ||
    null
  );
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
    const sourceUrl =
      toStr(bodyRecord.sourceUrl) || toStr(bodyRecord.pageUrl) || toStr(bodyRecord.url) || "";
    const sourceConfigs = await prisma.dqzImportSource.findMany({
      where: { enabled: true },
      select: {
        id: true,
        name: true,
        url: true,
        factoryId: true,
        factoryName: true,
        productTypeHint: true,
        productTypes: {
          select: {
            productType: true,
          },
        },
        warehouseName: true,
      },
      orderBy: [{ sortOrder: "asc" }, { id: "desc" }],
    });

    let created = 0;
    let skipped = 0;
    const errors: Array<{ index: number; spec?: string; reason: string }> = [];
    const preparedRows: Omit<Prisma.DqzsteelRawPriceCreateManyInput, "batchId">[] = [];

    for (let i = 0; i < rowsRaw.length; i += 1) {
      const rowRaw = asRecord(rowsRaw[i]);

      const dqzProductName = toStr(rowRaw.dqzProductName);
      const specRaw = normalizeDqzsteelRawSpec(toStr(rowRaw.spec));
      const material =
        extractMaterial(rowRaw.material) ||
        extractMaterial(rowRaw.remark) ||
        extractMaterial(asRecord(rowRaw.rawJson).remark) ||
        null;
      const mappedProductType = resolveDqzsteelProductCodeWithSpec(dqzProductName, specRaw) || "";
      const spec = normalizeDqzsteelImportSpec({
        spec: specRaw,
        productType: mappedProductType,
        productName: dqzProductName,
      });
      if (!mappedProductType) {
        skipped += 1;
        errors.push({
          index: i,
          spec: toStr(rowRaw.spec),
          reason: `未匹配到下拉品类: ${dqzProductName}`,
        });
        continue;
      }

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
      const matchedSource = matchSourceConfig(sourceConfigs, {
        sourceUrl,
        factoryId,
        factoryName,
      });
      const hintedProductTypes = matchedSource ? normalizeSourceProductTypes(matchedSource) : [];
      if (hintedProductTypes.length && !hintedProductTypes.includes(mappedProductType)) {
        skipped += 1;
        continue;
      }
      const warehouseName =
        toStr(rowRaw.warehouseName) ||
        (matchedSource?.warehouseName ? toStr(matchedSource.warehouseName) || null : null) ||
        null;
      const sourceName =
        toStr(asRecord(rowRaw.rawJson).sourceName) ||
        toStr(rowRaw.sourceName) ||
        toStr(matchedSource?.factoryName) ||
        toStr(matchedSource?.name) ||
        factoryName;

      preparedRows.push({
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
        rawJson: {
          ...rowRaw,
          material,
          sourceName,
          sourceUrl,
          sourceId: matchedSource?.id ? String(matchedSource.id) : null,
          sourceConfigName: matchedSource?.name || null,
        } as Prisma.InputJsonValue,
        createdAt: new Date(),
      });

      created += 1;
    }

    if (preparedRows.length === 0) {
      return jsonWithCors(
        { ok: false, msg: "没有可导入的有效数据", skipped, errors },
        { status: 400 }
      );
    }

    const grouped = new Map<string, Omit<Prisma.DqzsteelRawPriceCreateManyInput, "batchId">[]>();
    for (const row of preparedRows) {
      if (!grouped.has(row.productType)) grouped.set(row.productType, []);
      grouped.get(row.productType)!.push(row);
    }

    const batchResults: Array<{
      batchId: string;
      productType: string;
      created: number;
      updated: number;
      skipped: number;
    }> = [];

    await prisma.$transaction(async (tx) => {
      for (const [productType, rows] of grouped.entries()) {
        const batchId = crypto.randomUUID();
        const rowsWithBatchId = rows.map((r) => ({ ...r, batchId }));
        await tx.dqzsteelRawPrice.createMany({ data: rowsWithBatchId });
        await tx.importBatchLog.create({
          data: {
            batchId,
            source: "dqzsteel_raw",
            payloadCount: rows.length,
            createdCount: rows.length,
            updatedCount: 0,
            skippedCount: 0,
            errorCount: 0,
            createdAt: new Date(),
          },
        });
        batchResults.push({
          batchId,
          productType,
          created: rows.length,
          updated: 0,
          skipped: 0,
        });
      }
    });

    const mainBatchId = batchResults[0]?.batchId || null;

    return jsonWithCors({
      ok: true,
      mode: "draft",
      batchId: mainBatchId,
      batches: batchResults,
      created,
      updated: 0,
      skipped,
      errors,
      msg:
        batchResults.length > 1
          ? `已按品类拆分为 ${batchResults.length} 个待审核草稿，请到对应矩阵页面编辑并保存入库`
          : "已保存为待审核草稿，请到对应矩阵页面编辑并保存入库",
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
