// src/app/api/admin/sales-leads/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const q = (searchParams.get("q") || "").trim();
    const take = Math.min(Number(searchParams.get("take") || 50), 200);
    const skip = Math.max(Number(searchParams.get("skip") || 0), 0);

    const where: {
      status?: string;
      OR?: Array<Record<string, { contains: string }>>;
    } = {};
    if (status) where.status = status;
    if (q) {
      where.OR = [
        { phone: { contains: q } },
        { name: { contains: q } },
        { productName: { contains: q } },
        { productSpec: { contains: q } },
      ];
    }

    const [rows, total] = await Promise.all([
      prisma.sales_lead.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        skip,
      }),
      prisma.sales_lead.count({ where }),
    ]);

    return NextResponse.json({ ok: true, rows, total });
  } catch (error) {
    console.error("sales-leads list error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "服务器错误" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const row = await prisma.sales_lead.create({
      data: {
        source: body.source || "manual",
        name: body.name || null,
        phone: body.phone || null,
        wechat: body.wechat || null,
        productName: body.productName || null,
        productSpec: body.productSpec || null,
        intentScore: Number(body.intentScore || 0),
        status: body.status || "new",
      },
    });
    return NextResponse.json({ ok: true, row });
  } catch (error) {
    console.error("sales-leads create error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "服务器错误" },
      { status: 500 }
    );
  }
}
