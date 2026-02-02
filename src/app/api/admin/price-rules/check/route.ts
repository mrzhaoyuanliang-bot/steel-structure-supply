// src/app/api/admin/price-rules/check/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function toStr(v: unknown) {
  return (v ? String(v) : "").toString().trim();
}
function normalizeSourceName(v: unknown): string | null {
  const s = toStr(v);
  return s ? s : null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const productType = toStr(body.productType);
    const ruleType = toStr(body.ruleType);
    const condition = toStr(body.condition);
    const sourceName = normalizeSourceName(body.sourceName);

    if (!productType || !ruleType || !condition) {
      return NextResponse.json({ exists: false, ok: true });
    }

    const exists = await prisma.productpricerule.findFirst({
      where: {
        productType,
        ruleType,
        condition,
        // ✅ 查重：通用时兼容 null/""
        ...(sourceName ? { sourceName } : { OR: [{ sourceName: null }, { sourceName: "" }] }),
      },
      select: { id: true },
    });

    return NextResponse.json({ ok: true, exists: !!exists });
  } catch {
    return NextResponse.json({ ok: true, exists: false });
  }
}
