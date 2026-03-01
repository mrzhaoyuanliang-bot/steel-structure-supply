import { NextRequest, NextResponse } from "next/server";
import { Prisma, productbaseprice, SupplierRule } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { dqzsteelProductMap } from "@/lib/importers/dqzsteelProductMap";
import { computePriceByEngine } from "@/lib/pricing/priceEngine";
import { PriceRuleRow } from "@/lib/pricing/priceRuleTypes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LooseRecord = Record<string, unknown>;

type PricingConfig = {
  taxRate: number;
  profitWithTax: number;
  profitWithoutTax: number;
  inputPriceIsTaxed: boolean;
  sourceKey: string;
  sourceName: string;
  sourceType: string;
  warehouseName: string | null;
};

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

function normalizeName(s: string) {
  return s
    .replace(/\s+/g, "")
    .replace(/[()（）【】\[\]{}]/g, "")
    .toLowerCase();
}

function normalizeSpec(spec: string) {
  return spec.replace(/[×xX]/g, "*").replace(/\s+/g, "").trim();
}

function parseSpecForRules(specRaw: string): { spec: string; thickness: number | string | null; width: number | null } {
  const spec = normalizeSpec(specRaw);
  if (!spec) return { spec: "标准规格", thickness: null, width: null };

  const nums = spec.match(/[0-9]+(?:\.[0-9]+)?/g)?.map((x) => Number(x)) || [];
  const validNums = nums.filter((n) => Number.isFinite(n));

  let width: number | null = null;
  let thickness: number | string | null = null;

  if (validNums.length >= 2) {
    width = validNums[0];
    thickness = validNums[validNums.length - 1];
  } else if (validNums.length === 1) {
    const n = validNums[0];
    if (n <= 30) thickness = n;
    else width = n;
  }

  return {
    spec,
    thickness,
    width,
  };
}

function buildSourceKey(factoryId: string | null, factoryName: string) {
  const idPart = toStr(factoryId) || "unknown";
  const namePart = toStr(factoryName) || "unknown";
  return `DQZ:${idPart}:${namePart}`.slice(0, 120);
}

function scoreBaseConfig(
  item: Pick<productbaseprice, "factory" | "sourceName" | "sourceKey" | "warehouseName">,
  factoryName: string,
  warehouseName: string | null
) {
  const target = normalizeName(factoryName);
  const rowFactory = normalizeName(item.factory || "");
  const rowSourceName = normalizeName(item.sourceName || "");
  const rowSourceKey = normalizeName(item.sourceKey || "");
  const rowWarehouse = normalizeName(item.warehouseName || "");
  const targetWarehouse = normalizeName(warehouseName || "");

  let score = 0;

  if (rowFactory && rowFactory === target) score += 120;
  if (rowSourceName && rowSourceName === target) score += 120;
  if (rowSourceKey && rowSourceKey === target) score += 100;
  if (rowSourceKey && target && rowSourceKey.includes(target)) score += 80;
  if (rowFactory && target && rowFactory.includes(target)) score += 70;
  if (rowSourceName && target && rowSourceName.includes(target)) score += 70;

  if (targetWarehouse) {
    if (rowWarehouse && rowWarehouse === targetWarehouse) score += 40;
    else if (!rowWarehouse) score += 5;
  }

  return score;
}

function scoreSupplierRule(
  rule: SupplierRule & { supplier: { name: string; shortName: string | null; warehouseName: string | null } },
  factoryName: string,
  warehouseName: string | null
) {
  const target = normalizeName(factoryName);
  const rowName = normalizeName(rule.supplier.name || "");
  const rowShort = normalizeName(rule.supplier.shortName || "");
  const rowWarehouse = normalizeName(rule.supplier.warehouseName || "");
  const targetWarehouse = normalizeName(warehouseName || "");

  let score = 0;
  if (rowName && rowName === target) score += 120;
  if (rowShort && rowShort === target) score += 100;
  if (rowName && target && rowName.includes(target)) score += 70;
  if (rowShort && target && rowShort.includes(target)) score += 50;

  if (targetWarehouse) {
    if (rowWarehouse && rowWarehouse === targetWarehouse) score += 40;
    else if (!rowWarehouse) score += 5;
  }

  return score;
}

async function loadRules(productType: string): Promise<PriceRuleRow[]> {
  const rawRules = await prisma.productpricerule.findMany({
    where: { productType, isActive: true },
    orderBy: { updatedAt: "desc" },
  });

  return rawRules.map((rule) => ({
    ...rule,
    condition: rule.condition || "",
  }));
}

async function resolvePricingConfig(
  productType: string,
  factoryName: string,
  warehouseName: string | null,
  fallbackFactoryId: string | null
): Promise<PricingConfig | null> {
  const baseCandidates = await prisma.productbaseprice.findMany({
    where: { productType },
    orderBy: { updatedAt: "desc" },
    take: 200,
    select: {
      id: true,
      factory: true,
      sourceType: true,
      sourceKey: true,
      sourceName: true,
      warehouseName: true,
      includeTax: true,
      discountRate: true,
      profitWithTax: true,
      profitWithoutTax: true,
    },
  });

  if (baseCandidates.length > 0) {
    let best: (typeof baseCandidates)[number] | null = null;
    let bestScore = 0;

    for (const candidate of baseCandidates) {
      const score = scoreBaseConfig(candidate, factoryName, warehouseName);
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }

    if (best && bestScore > 0) {
      const sourceName = toStr(best.sourceName) || toStr(best.factory) || factoryName;
      const sourceKey =
        toStr(best.sourceKey) ||
        (sourceName ? `FACTORY:${sourceName}` : buildSourceKey(fallbackFactoryId, factoryName));

      return {
        taxRate: Number(best.discountRate ?? 0.08),
        profitWithTax: Number(best.profitWithTax ?? 0),
        profitWithoutTax: Number(best.profitWithoutTax ?? 0),
        inputPriceIsTaxed: best.includeTax ?? true,
        sourceType: toStr(best.sourceType) || "FACTORY",
        sourceKey,
        sourceName,
        warehouseName: toStr(best.warehouseName) || warehouseName || null,
      };
    }
  }

  const supplierRules = await prisma.supplierRule.findMany({
    where: { productType },
    include: {
      supplier: {
        select: {
          name: true,
          shortName: true,
          warehouseName: true,
        },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 200,
  });

  if (supplierRules.length > 0) {
    let best: (typeof supplierRules)[number] | null = null;
    let bestScore = 0;

    for (const candidate of supplierRules) {
      const score = scoreSupplierRule(candidate, factoryName, warehouseName);
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }

    if (best && bestScore > 0) {
      const sourceName = toStr(best.supplier.name) || factoryName;
      const sourceKey = `FACTORY:${sourceName}`;

      return {
        taxRate: Number(best.discountRateOverride ?? 0.08),
        profitWithTax: Number(best.profitWithTaxOverride ?? 0),
        profitWithoutTax: Number(best.profitWithoutTaxOverride ?? 0),
        inputPriceIsTaxed: true,
        sourceType: "FACTORY",
        sourceKey,
        sourceName,
        warehouseName: toStr(best.supplier.warehouseName) || warehouseName || null,
      };
    }
  }

  return null;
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
    let updated = 0;
    let skipped = 0;
    const errors: Array<{ index: number; spec?: string; reason: string }> = [];

    const rulesCache = new Map<string, PriceRuleRow[]>();
    const configCache = new Map<string, PricingConfig | null>();

    let rawTableWritable = true;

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

      const rowWarehouseName = toStr(rowRaw.warehouseName) || null;
      const configCacheKey = `${mappedProductType}|${factoryName}|${rowWarehouseName || ""}`;

      let config = configCache.get(configCacheKey);
      if (config === undefined) {
        config = await resolvePricingConfig(mappedProductType, factoryName, rowWarehouseName, factoryId);
        configCache.set(configCacheKey, config || null);
      }

      if (!config) {
        skipped += 1;
        errors.push({
          index: i,
          spec,
          reason: `未找到利润配置：${mappedProductType}/${factoryName}，请先在管类矩阵保存该厂家/品类配置`,
        });
        continue;
      }

      let rules = rulesCache.get(mappedProductType);
      if (!rules) {
        rules = await loadRules(mappedProductType);
        rulesCache.set(mappedProductType, rules);
      }

      const parsedSpec = parseSpecForRules(spec);
      const calc = computePriceByEngine({
        productType: mappedProductType,
        spec: {
          thickness: parsedSpec.thickness,
          width: parsedSpec.width,
          material: null,
          usage: null,
        },
        base: {
          basePrice,
          profitWithTax: config.profitWithTax,
          discountRate: config.taxRate,
          includeTax: config.inputPriceIsTaxed,
        },
        rules,
      });

      const thicknessStr =
        parsedSpec.thickness !== null && parsedSpec.thickness !== undefined
          ? String(parsedSpec.thickness)
          : null;

      const rowWhere: Prisma.productpriceflatProductTypeSpecThicknessMaterialWarehouseNameCompoundUniqueInput = {
        productType: mappedProductType,
        spec,
        thickness: thicknessStr,
        material: null,
        warehouseName: config.warehouseName,
      };

      const existing = await prisma.productpriceflat.findUnique({
        where: { productType_spec_thickness_material_warehouseName: rowWhere },
        select: { id: true },
      });

      const data: Prisma.productpriceflatUncheckedCreateInput = {
        productType: mappedProductType,
        spec,
        thickness: thicknessStr,
        material: null,
        priceTax: calc.finalTaxIncluded,
        priceNet: calc.finalNet,
        unit: "吨",
        warehouseName: config.warehouseName,
        sourceType: config.sourceType,
        sourceKey: config.sourceKey || buildSourceKey(factoryId, factoryName),
        sourceName: config.sourceName || factoryName,
        sourceTable: "dqzsteel_import",
        updatedAt: new Date(),
      };

      await prisma.productpriceflat.upsert({
        where: { productType_spec_thickness_material_warehouseName: rowWhere },
        update: data,
        create: data,
      });

      if (existing) updated += 1;
      else created += 1;

      if (rawTableWritable) {
        try {
          await prisma.$executeRaw`
            INSERT INTO dqzsteel_raw_prices (
              batch_id,
              factory_id,
              factory_name,
              source_key,
              product_type,
              dqz_product_name,
              spec,
              base_price,
              final_price_tax,
              final_price_net,
              price_yesterday,
              pack,
              remark,
              dqz_updated_at,
              warehouse_name,
              raw_json,
              created_at
            )
            VALUES (
              ${batchId},
              ${factoryId},
              ${factoryName},
              ${data.sourceKey || null},
              ${mappedProductType},
              ${dqzProductName},
              ${spec},
              ${basePrice},
              ${calc.finalTaxIncluded},
              ${calc.finalNet},
              ${toNum(rowRaw.priceYesterday)},
              ${toStr(rowRaw.pack) || null},
              ${toStr(rowRaw.remark) || null},
              ${toStr(rowRaw.updatedAt) || null},
              ${config.warehouseName},
              ${JSON.stringify(rowRaw)},
              ${new Date()}
            )
          `;
        } catch (err) {
          rawTableWritable = false;
          console.warn("dqzsteel_raw_prices 写入失败，后续跳过 raw 写入:", err);
        }
      }
    }

    try {
      await prisma.$executeRaw`
        INSERT INTO import_batch_logs (
          batch_id,
          source,
          payload_count,
          created_count,
          updated_count,
          skipped_count,
          error_count,
          created_at
        )
        VALUES (
          ${batchId},
          ${"dqzsteel"},
          ${rowsRaw.length},
          ${created},
          ${updated},
          ${skipped},
          ${errors.length},
          ${new Date()}
        )
      `;
    } catch (err) {
      console.warn("import_batch_logs 写入失败:", err);
    }

    return jsonWithCors({
      ok: true,
      batchId,
      created,
      updated,
      skipped,
      errors,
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
