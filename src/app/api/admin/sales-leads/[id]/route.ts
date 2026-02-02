// src/app/api/admin/sales-leads/[id]/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getIdFromUrl(req: Request) {
  const url = new URL(req.url);
  const parts = url.pathname.split("/");
  const idStr = parts[parts.length - 1];
  return Number(idStr);
}

export async function GET(req: Request) {
  try {
    const id = getIdFromUrl(req);
    const row = await prisma.sales_lead.findUnique({ where: { id } });
    if (!row) return NextResponse.json({ ok: false, error: "未找到" }, { status: 404 });
    return NextResponse.json({ ok: true, row });
  } catch (error) {
    console.error("sales-leads get error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "服务器错误" },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const id = getIdFromUrl(req);
    const body = await req.json().catch(() => ({}));
    const row = await prisma.sales_lead.update({
      where: { id },
      data: {
        name: body.name ?? undefined,
        phone: body.phone ?? undefined,
        wechat: body.wechat ?? undefined,
        productName: body.productName ?? undefined,
        productSpec: body.productSpec ?? undefined,
        intentScore:
          body.intentScore != null ? Number(body.intentScore) : undefined,
        status: body.status ?? undefined,
        lastActionAt: body.lastActionAt ? new Date(body.lastActionAt) : undefined,
      },
    });
    return NextResponse.json({ ok: true, row });
  } catch (error) {
    console.error("sales-leads update error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "服务器错误" },
      { status: 500 }
    );
  }
}
