// src/app/api/admin/quote-tasks/[id]/route.ts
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
    const row = await prisma.quote_task.findUnique({ where: { id } });
    if (!row) return NextResponse.json({ ok: false, error: "未找到" }, { status: 404 });
    return NextResponse.json({ ok: true, row });
  } catch (error) {
    console.error("quote-tasks get error:", error);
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
    const row = await prisma.quote_task.update({
      where: { id },
      data: {
        status: body.status ?? undefined,
        managerNote: body.managerNote ?? undefined,
      },
    });
    return NextResponse.json({ ok: true, row });
  } catch (error) {
    console.error("quote-tasks update error:", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "服务器错误" },
      { status: 500 }
    );
  }
}
