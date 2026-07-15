import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const numericId = Number(id);
    const body = (await req.json()) as { status?: string };
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ ok: false, msg: "无效询盘编号" }, { status: 400 });
    }
    if (!body.status || !["pending", "resolved"].includes(body.status)) {
      return NextResponse.json({ ok: false, msg: "无效状态" }, { status: 400 });
    }

    const item = await prisma.contactRequest.update({
      where: { id: numericId },
      data: { status: body.status },
    });
    return NextResponse.json({ ok: true, msg: "状态更新成功", item });
  } catch (error) {
    console.error("修改询盘状态失败:", error);
    return NextResponse.json({ ok: false, msg: "服务器错误" }, { status: 500 });
  }
}
