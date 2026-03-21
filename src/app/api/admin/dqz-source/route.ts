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

export async function GET() {
  try {
    const list = await prisma.dqzImportSource.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "desc" }],
    });
    return NextResponse.json({
      ok: true,
      list: list.map((x) => ({
        id: x.id.toString(),
        name: x.name,
        url: x.url,
        enabled: x.enabled,
        sortOrder: x.sortOrder,
        productTypeHint: x.productTypeHint,
        factoryId: x.factoryId,
        factoryName: x.factoryName,
        warehouseName: x.warehouseName,
        latitude: x.latitude,
        longitude: x.longitude,
        taxRate: x.taxRate,
        profitWithTax: x.profitWithTax,
        profitWithoutTax: x.profitWithoutTax,
        isTaxIncluded: x.isTaxIncluded,
        notes: x.notes,
        updatedAt: x.updatedAt,
      })),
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
      productTypeHint: toStr(body.productTypeHint) || null,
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
      ? await prisma.dqzImportSource.update({
          where: { id: BigInt(idRaw) },
          data,
        })
      : await prisma.dqzImportSource.create({ data });

    return NextResponse.json({
      ok: true,
      item: {
        id: saved.id.toString(),
        name: saved.name,
        url: saved.url,
        enabled: saved.enabled,
        sortOrder: saved.sortOrder,
        productTypeHint: saved.productTypeHint,
        factoryId: saved.factoryId,
        factoryName: saved.factoryName,
        warehouseName: saved.warehouseName,
        latitude: saved.latitude,
        longitude: saved.longitude,
        taxRate: saved.taxRate,
        profitWithTax: saved.profitWithTax,
        profitWithoutTax: saved.profitWithoutTax,
        isTaxIncluded: saved.isTaxIncluded,
        notes: saved.notes,
        updatedAt: saved.updatedAt,
      },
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
