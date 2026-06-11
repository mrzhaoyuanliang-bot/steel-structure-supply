import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type PublishStateRow = {
  productType: string;
  factory: string;
  isPublished: boolean | number | bigint | string | null;
};

function keyOf(productType: string, factory: string) {
  return `${String(productType || "").trim()}__${String(factory || "").trim()}`;
}

function isMissingPublishColumnError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || "");
  return message.includes("is_published") || message.includes("Unknown column");
}

function normalizeBool(value: unknown) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "bigint") return value !== BigInt(0);
  if (typeof value === "string") return value !== "0" && value.toLowerCase() !== "false";
  return true;
}

export async function getMatrixPublishStateMap(input: {
  productTypes: string[];
  factories: string[];
}) {
  const productTypes = Array.from(
    new Set(input.productTypes.map((item) => String(item || "").trim()).filter(Boolean))
  );
  const factories = Array.from(
    new Set(input.factories.map((item) => String(item || "").trim()).filter(Boolean))
  );
  const out = new Map<string, boolean>();

  if (!productTypes.length || !factories.length) return out;

  try {
    const rows = await prisma.$queryRaw<PublishStateRow[]>(Prisma.sql`
      SELECT
        sr.productType AS productType,
        s.name AS factory,
        sr.is_published AS isPublished
      FROM supplier_rules sr
      INNER JOIN suppliers s ON s.id = sr.supplierId
      WHERE sr.productType IN (${Prisma.join(productTypes)})
        AND s.name IN (${Prisma.join(factories)})
    `);

    for (const row of rows) {
      out.set(keyOf(row.productType, row.factory), normalizeBool(row.isPublished));
    }
  } catch (error) {
    if (!isMissingPublishColumnError(error)) throw error;
  }

  return out;
}

export function getPublishStateFromMap(
  stateMap: Map<string, boolean>,
  productType: string,
  factory: string
) {
  return stateMap.get(keyOf(productType, factory)) ?? true;
}

export async function setMatrixPublishState(input: {
  productType: string;
  factory: string;
  isPublished: boolean;
}) {
  const productType = String(input.productType || "").trim();
  const factory = String(input.factory || "").trim();
  if (!productType || !factory) throw new Error("缺少品类或厂家");

  const supplier = await prisma.supplier.findFirst({
    where: { name: factory },
    select: { id: true },
  });
  if (!supplier) throw new Error("未找到厂家");

  try {
    const updated = await prisma.$executeRaw(Prisma.sql`
      UPDATE supplier_rules
      SET is_published = ${input.isPublished}
      WHERE supplierId = ${supplier.id}
        AND productType = ${productType}
    `);

    if (updated <= 0) throw new Error("未找到该厂家品类配置");
  } catch (error) {
    if (isMissingPublishColumnError(error)) {
      throw new Error("缺少 supplier_rules.is_published 字段，请先执行下架功能 DDL");
    }
    throw error;
  }
}

export async function filterPublishedSnapshots<T extends { factory?: unknown }>(
  productType: string,
  snapshots: T[]
) {
  const factories = snapshots.map((item) => String(item.factory || "").trim()).filter(Boolean);
  const stateMap = await getMatrixPublishStateMap({
    productTypes: [productType],
    factories,
  });

  return snapshots.filter((item) =>
    getPublishStateFromMap(stateMap, productType, String(item.factory || ""))
  );
}
