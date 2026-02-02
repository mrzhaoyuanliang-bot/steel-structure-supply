// src/app/api/admin/sales-actions/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const leadId = Number(searchParams.get("leadId") || 0);
    const take = Math.min(Number(searchParams.get("take") || 50), 200);
    const skip = Math.max(Number(searchParams.get("skip") || 0), 0);

    const where: { leadId?: number } = {};
    if (leadId) where.leadId = leadId;

    const [rows, total] = await Promise.all([
      prisma.sales_action_log.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        skip,
      }),
      prisma.sales_action_log.count({ where }),
    ]);

    return NextResponse.json({ ok: true, rows, total });
  } catch (error) {
    console.error("sales-actions list error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "服务器错误" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const row = await prisma.sales_action_log.create({
      data: {
        leadId: body.leadId || null,
        actionType: body.actionType || null,
        channel: body.channel || null,
        payload: body.payload ? JSON.stringify(body.payload) : null,
        result: body.result ? JSON.stringify(body.result) : null,
      },
    });
    return NextResponse.json({ ok: true, row });
  } catch (error) {
    console.error("sales-actions create error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "服务器错误" },
      { status: 500 }
    );
  }
}
