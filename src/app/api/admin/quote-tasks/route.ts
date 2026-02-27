// src/app/api/admin/quote-tasks/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const take = Math.min(Number(searchParams.get("take") || 50), 200);
    const skip = Math.max(Number(searchParams.get("skip") || 0), 0);

    const where: { status?: string } = {};
    if (status) where.status = status;

    const [rows, total] = await Promise.all([
      prisma.quote_task.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        skip,
      }),
      prisma.quote_task.count({ where }),
    ]);

    return NextResponse.json({ ok: true, rows, total });
  } catch (error) {
    console.error("quote-tasks list error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "服务器错误" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const row = await prisma.quote_task.create({
      data: {
        leadId: body.leadId || null,
        productName: body.productName || null,
        productSpec: body.productSpec || null,
        status: body.status || "pending",
        managerNote: body.managerNote || null,
      },
    });
    return NextResponse.json({ ok: true, row });
  } catch (error) {
    console.error("quote-tasks create error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "服务器错误" },
      { status: 500 }
    );
  }
}
