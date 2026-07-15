import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ ok: false, msg: "无效询盘编号" }, { status: 400 });
    }
    const item = await prisma.contactRequest.findUnique({ where: { id: numericId } });
    if (!item) {
      return NextResponse.json({ ok: false, msg: "询盘不存在" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    console.error("获取询盘详情失败:", error);
    return NextResponse.json({ ok: false, msg: "服务器错误" }, { status: 500 });
  }
}
