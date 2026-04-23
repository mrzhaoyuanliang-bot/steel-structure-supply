// src/lib/dqz-source-defaults.ts
import { prisma } from "@/lib/prisma";

type LooseRecord = Record<string, unknown>;

export type DqzSourceDefaults = {
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  factoryName: string | null;
  warehouseName: string | null;
  latitude: number | null;
  longitude: number | null;
  taxRate: number | null;
  profitWithTax: number | null;
  profitWithoutTax: number | null;
  isTaxIncluded: boolean;
};

export type DraftSourceLookupInput = {
  productType: string;
  factoryName: string | null;
  sourceName: string | null;
  factoryId: string | null;
  sourceId: string | null;
  sourceUrl: string | null;
};

function toStr(value: unknown): string {
  return String(value ?? "").trim();
}

function toNullableString(value: unknown): string | null {
  const text = toStr(value);
  return text || null;
}

function normalizeUrl(value: string | null | undefined) {
  return toStr(value).replace(/\/+$/, "").toLowerCase();
}

function normalizeText(value: string | null | undefined) {
  return toStr(value).replace(/\s+/g, "").toLowerCase();
}

function resolveSourceProductTypes(row: {
  productTypeHint?: string | null;
  productTypes?: Array<{ productType: string }>;
}) {
  return Array.from(
    new Set(
      [
        ...(row.productTypes || []).map((entry) => toStr(entry.productType)),
        toStr(row.productTypeHint),
      ].filter(Boolean)
    )
  );
}

function toSourceDefaults(row: {
  id: bigint;
  name: string;
  url: string;
  factoryName: string | null;
  warehouseName: string | null;
  latitude: number | null;
  longitude: number | null;
  taxRate: number | null;
  profitWithTax: number | null;
  profitWithoutTax: number | null;
  isTaxIncluded: boolean;
}) {
  return {
    sourceId: row.id.toString(),
    sourceName: row.name,
    sourceUrl: row.url,
    factoryName: row.factoryName,
    warehouseName: row.warehouseName,
    latitude: row.latitude,
    longitude: row.longitude,
    taxRate: row.taxRate,
    profitWithTax: row.profitWithTax,
    profitWithoutTax: row.profitWithoutTax,
    isTaxIncluded: row.isTaxIncluded !== false,
  } satisfies DqzSourceDefaults;
}

export function readDraftSourceLookup(
  rawJson: unknown,
  fallback?: Partial<DraftSourceLookupInput>
) {
  const raw = rawJson && typeof rawJson === "object" ? (rawJson as LooseRecord) : {};
  return {
    productType: toStr(raw.productType || fallback?.productType),
    factoryName: toNullableString(raw.factoryName || fallback?.factoryName),
    sourceName: toNullableString(raw.sourceName || fallback?.sourceName),
    factoryId: toNullableString(raw.factoryId || fallback?.factoryId),
    sourceId: toNullableString(raw.sourceId || fallback?.sourceId),
    sourceUrl: toNullableString(raw.sourceUrl || raw.url || raw.pageUrl || fallback?.sourceUrl),
  } satisfies DraftSourceLookupInput;
}

export async function findDqzSourceDefaults(
  input: DraftSourceLookupInput
): Promise<DqzSourceDefaults | null> {
  const productType = toStr(input.productType);
  const sourceId = toStr(input.sourceId);
  const sourceUrl = normalizeUrl(input.sourceUrl);
  const factoryId = toStr(input.factoryId);
  const factoryName = toStr(input.factoryName);
  const sourceName = toStr(input.sourceName);
  const normalizedFactoryName = normalizeText(factoryName);
  const normalizedSourceName = normalizeText(sourceName);

  if (sourceId) {
    const exact = await prisma.dqzImportSource.findUnique({
      where: { id: BigInt(sourceId) },
      select: {
        id: true,
        name: true,
        url: true,
        factoryName: true,
        warehouseName: true,
        latitude: true,
        longitude: true,
        taxRate: true,
        profitWithTax: true,
        profitWithoutTax: true,
        isTaxIncluded: true,
      },
    });
    if (exact) return toSourceDefaults(exact);
  }

  const rows = await prisma.dqzImportSource.findMany({
    where: {
      enabled: true,
      OR: [
        sourceUrl ? { url: input.sourceUrl || undefined } : undefined,
        factoryId ? { factoryId } : undefined,
        factoryName ? { factoryName } : undefined,
        sourceName ? { factoryName: sourceName } : undefined,
        sourceName ? { name: sourceName } : undefined,
      ].filter(Boolean) as Array<Record<string, unknown>>,
    },
    orderBy: [{ sortOrder: "asc" }, { id: "desc" }],
    select: {
      id: true,
      name: true,
      url: true,
      productTypeHint: true,
      productTypes: {
        select: {
          productType: true,
        },
      },
      factoryId: true,
      factoryName: true,
      warehouseName: true,
      latitude: true,
      longitude: true,
      taxRate: true,
      profitWithTax: true,
      profitWithoutTax: true,
      isTaxIncluded: true,
    },
  });

  if (!rows.length) return null;

  const scored = rows
    .map((row) => {
      const rowName = normalizeText(row.name);
      const rowFactoryName = normalizeText(row.factoryName);
      let score = 0;
      if (sourceUrl && normalizeUrl(row.url) === sourceUrl) score += 100;
      if (factoryId && toStr(row.factoryId) === factoryId) score += 50;
      if (factoryName && toStr(row.factoryName) === factoryName) score += 30;
      if (sourceName && toStr(row.factoryName) === sourceName) score += 45;
      if (sourceName && toStr(row.name) === sourceName) score += 20;
      if (
        normalizedSourceName &&
        ((rowFactoryName && rowFactoryName.includes(normalizedSourceName)) ||
          (rowName && rowName.includes(normalizedSourceName)))
      ) {
        score += 15;
      }
      if (
        normalizedFactoryName &&
        ((rowFactoryName && rowFactoryName.includes(normalizedFactoryName)) ||
          (rowName && rowName.includes(normalizedFactoryName)))
      ) {
        score += 10;
      }
      const rowProductTypes = resolveSourceProductTypes(row);
      if (!rowProductTypes.length || rowProductTypes.includes(productType)) score += 10;
      return { row, score };
    })
    .sort((a, b) => b.score - a.score || Number(b.row.id - a.row.id));

  const best = scored[0];
  if (!best || best.score <= 0) return null;
  return toSourceDefaults(best.row);
}

export function applySourceDefaultsToDraft<T extends Record<string, unknown>>(
  draft: T,
  defaults: DqzSourceDefaults | null
) {
  if (!defaults) {
    return {
      ...draft,
      parameterSource: "manual",
      parameterSourceLabel: "手工填写",
      sourceDefaults: null,
    };
  }

  const hasValue = (value: unknown) =>
    value !== null && value !== undefined && String(value).trim() !== "";

  return {
    ...draft,
    // 草稿审核场景下，厂家优先使用采集源配置里的默认厂家名；
    // 草稿原始值常常是“自助采购/页面名”，不适合直接作为矩阵厂家。
    factory: defaults.factoryName || (hasValue(draft.factory) ? draft.factory : ""),
    warehouseName: hasValue(draft.warehouseName)
      ? draft.warehouseName
      : defaults.warehouseName || "",
    latitude: hasValue(draft.latitude) ? draft.latitude : defaults.latitude,
    longitude: hasValue(draft.longitude) ? draft.longitude : defaults.longitude,
    discountRate: hasValue(draft.discountRate) ? draft.discountRate : (defaults.taxRate ?? 0.08),
    profitWithTax: hasValue(draft.profitWithTax)
      ? draft.profitWithTax
      : (defaults.profitWithTax ?? 60),
    profitWithoutTax: hasValue(draft.profitWithoutTax)
      ? draft.profitWithoutTax
      : (defaults.profitWithoutTax ?? 40),
    includeTax:
      draft.includeTax !== undefined && draft.includeTax !== null
        ? draft.includeTax
        : defaults.isTaxIncluded,
    parameterSource: "dqz_default",
    parameterSourceLabel: "采集源默认值",
    sourceDefaults: defaults,
  };
}
