// src/app/api/admin/price-rules/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { SafeInput, ListResponse, safeToString, PriceRuleData } from "@/types/common";

export const runtime = "nodejs";

function toStr(v: SafeInput): string {
  return safeToString(v);
}

function normalizeSourceName(v: SafeInput): string | null {
  const s = toStr(v);
  return s ? s : null; // ✅ "" -> null
}

function sourceWhereForQuery(sourceNameParam: string | null) {
  // ✅ 通用：兼容老数据（NULL 或 空串）
  if (!sourceNameParam) {
    return { OR: [{ sourceName: null }, { sourceName: "" }] };
  }
  // ✅ 指定厂家：返回“厂家专属 + 通用”
  return {
    OR: [{ sourceName: sourceNameParam }, { sourceName: null }, { sourceName: "" }],
  };
}

export async function GET(req: NextRequest): Promise<NextResponse<ListResponse<PriceRuleData>>> {
  try {
    const { searchParams } = new URL(req.url);
    const productType = toStr(searchParams.get("productType"));
    const sourceName = normalizeSourceName(searchParams.get("sourceName")); // 可能为空

    if (!productType) {
      return NextResponse.json({ ok: false, msg: "productType required" }, { status: 400 });
    }

    const rawItems = await prisma.productpricerule.findMany({
      where: {
        productType,
        isActive: true,
        ...sourceWhereForQuery(sourceName),
      },
      orderBy: [{ ruleType: "asc" }, { condition: "asc" }, { updatedAt: "desc" }],
    });

    // Map to PriceRuleData format, ensuring null values become empty strings
    const items: PriceRuleData[] = rawItems.map((item) => ({
      id: item.id,
      productType: item.productType,
      ruleType: item.ruleType,
      condition: item.condition || "", // Convert null to empty string
      adjustValue: item.adjustValue,
      remark: item.remark || "", // Convert null to empty string
      isActive: item.isActive,
      sourceType: item.sourceType,
      sourceName: item.sourceName,
      updatedAt: item.updatedAt,
    }));

    return NextResponse.json({ ok: true, items });
  } catch (e: any) {
    const error = e instanceof Error ? (e as Error).message : "GET failed";
    return NextResponse.json({ ok: false, msg: error }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const productType = toStr(body.productType);
    const ruleType = toStr(body.ruleType);
    const condition = body.condition === null ? null : toStr(body.condition); // 允许 null
    const adjustValue = Number(body.adjustValue);
    const remark = body.remark ? toStr(body.remark) : null;

    const sourceType = body.sourceType ? toStr(body.sourceType) : null;
    const sourceName = normalizeSourceName(body.sourceName); // ✅ null=通用

    if (!productType || !ruleType || !Number.isFinite(adjustValue)) {
      return NextResponse.json({ ok: false, msg: "invalid payload" }, { status: 400 });
    }

    const created = await prisma.productpricerule.create({
      data: {
        productType,
        ruleType,
        condition: condition || null,
        adjustValue,
        remark,
        isActive: true,
        sourceType: sourceType || null, // 你现在固定 factory
        sourceName, // ✅ null=通用
      },
    });

    return NextResponse.json({ ok: true, id: created.id });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, msg: (e as Error)?.message || "POST failed" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const id = Number(body.id);
    const adjustValue = Number(body.adjustValue);

    if (!Number.isFinite(id) || !Number.isFinite(adjustValue)) {
      return NextResponse.json({ ok: false, error: "invalid payload" }, { status: 400 });
    }

    await prisma.productpricerule.update({
      where: { id },
      data: { adjustValue },
    });

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: (e as Error)?.message || "PUT failed" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));

    if (!Number.isFinite(id)) {
      return NextResponse.json({ ok: false, error: "id required" }, { status: 400 });
    }

    await prisma.productpricerule.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: (e as any)?.message || "DELETE failed" },
      { status: 500 }
    );
  }
}
