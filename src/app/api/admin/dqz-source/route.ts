import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type LooseRecord = Record<string, unknown>;

function asRecord(v: unknown): LooseRecord {
  return v && typeof v === "object" ? (v as LooseRecord) : {};
}

function toStr(v: unknown): string {
  return String(v ?? "").trim();
}

function toInt(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function toNullableNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toBool(v: unknown, fallback = true): boolean {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (["1", "true", "yes", "on"].includes(s)) return true;
    if (["0", "false", "no", "off"].includes(s)) return false;
  }
  return fallback;
}

function toProductTypes(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .map((item) => toStr(item))
        .filter(Boolean)
    )
  );
}

function toSourcePayload(
  item: {
    id: bigint;
    name: string;
    url: string;
    enabled: boolean;
    sortOrder: number;
    productTypeHint: string | null;
    factoryId: string | null;
    factoryName: string | null;
    warehouseName: string | null;
    latitude: number | null;
    longitude: number | null;
    taxRate: number | null;
    profitWithTax: number | null;
    profitWithoutTax: number | null;
    isTaxIncluded: boolean;
    notes: string | null;
    updatedAt: Date;
    productTypes?: Array<{ productType: string }>;
  }
) {
  const productTypes = Array.from(
    new Set(
      (item.productTypes || [])
        .map((entry) => toStr(entry.productType))
        .filter(Boolean)
    )
  );

  return {
    id: item.id.toString(),
    name: item.name,
    url: item.url,
    enabled: item.enabled,
    sortOrder: item.sortOrder,
    productTypeHint: item.productTypeHint,
    productTypes,
    factoryId: item.factoryId,
    factoryName: item.factoryName,
    warehouseName: item.warehouseName,
    latitude: item.latitude,
    longitude: item.longitude,
    taxRate: item.taxRate,
    profitWithTax: item.profitWithTax,
    profitWithoutTax: item.profitWithoutTax,
    isTaxIncluded: item.isTaxIncluded,
    notes: item.notes,
    updatedAt: item.updatedAt,
  };
}

export async function GET() {
  try {
    const list = await prisma.dqzImportSource.findMany({
      include: {
        productTypes: {
          select: {
            productType: true,
          },
          orderBy: [{ productType: "asc" }],
        },
      },
      orderBy: [{ sortOrder: "asc" }, { id: "desc" }],
    });
    return NextResponse.json({
      ok: true,
      list: list.map((x) => toSourcePayload(x)),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, msg: err instanceof Error ? err.message : "获取失败" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = asRecord(await req.json().catch(() => ({})));

    const idRaw = toStr(body.id);
    const name = toStr(body.name);
    const url = toStr(body.url);
    const productTypes = toProductTypes(body.productTypes);

    if (!name || !url) {
      return NextResponse.json({ ok: false, msg: "name/url 不能为空" }, { status: 400 });
    }
    if (!/^https?:\/\/www\.dqzsteel\.com\//i.test(url)) {
      return NextResponse.json({ ok: false, msg: "仅支持 www.dqzsteel.com 地址" }, { status: 400 });
    }

    const data = {
      name,
      url,
      enabled: toBool(body.enabled, true),
      sortOrder: toInt(body.sortOrder, 0),
      productTypeHint: productTypes[0] || toStr(body.productTypeHint) || null,
      factoryId: toStr(body.factoryId) || null,
      factoryName: toStr(body.factoryName) || null,
      warehouseName: toStr(body.warehouseName) || null,
      latitude: toNullableNumber(body.latitude),
      longitude: toNullableNumber(body.longitude),
      taxRate: toNullableNumber(body.taxRate),
      profitWithTax: toNullableNumber(body.profitWithTax),
      profitWithoutTax: toNullableNumber(body.profitWithoutTax),
      isTaxIncluded: toBool(body.isTaxIncluded, true),
      notes: toStr(body.notes) || null,
    };

    const saved = idRaw
      ? await prisma.$transaction(async (tx) => {
          await tx.dqzImportSource.update({
            where: { id: BigInt(idRaw) },
            data,
          });
          await tx.dqzImportSourceProductType.deleteMany({
            where: { sourceId: BigInt(idRaw) },
          });
          if (productTypes.length) {
            await tx.dqzImportSourceProductType.createMany({
              data: productTypes.map((productType) => ({
                sourceId: BigInt(idRaw),
                productType,
              })),
            });
          }
          return tx.dqzImportSource.findUniqueOrThrow({
            where: { id: BigInt(idRaw) },
            include: {
              productTypes: {
                select: {
                  productType: true,
                },
                orderBy: [{ productType: "asc" }],
              },
            },
          });
        })
      : await prisma.dqzImportSource.create({
          data: {
            ...data,
            productTypes: productTypes.length
              ? {
                  create: productTypes.map((productType) => ({
                    productType,
                  })),
                }
              : undefined,
          },
          include: {
            productTypes: {
              select: {
                productType: true,
              },
              orderBy: [{ productType: "asc" }],
            },
          },
        });

    return NextResponse.json({
      ok: true,
      item: toSourcePayload(saved),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, msg: err instanceof Error ? err.message : "保存失败" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = toStr(searchParams.get("id"));
    if (!id) {
      return NextResponse.json({ ok: false, msg: "缺少 id" }, { status: 400 });
    }

    await prisma.dqzImportSource.delete({ where: { id: BigInt(id) } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, msg: err instanceof Error ? err.message : "删除失败" },
      { status: 500 }
    );
  }
}
