// src/app/api/admin/contact-requests/[id]/status/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    const body = await req.json();
    const { status } = body; // pending | resolved

    if (!status || !["pending", "resolved"].includes(status)) {
      return NextResponse.json({ ok: false, msg: "无效状态" }, { status: 400 });
    }

    const updated = await prisma.contactRequest.update({
      where: { id: Number(id) },
      data: { status },
    });

    return NextResponse.json({
      ok: true,
      msg: "状态更新成功",
      item: updated,
    });
  } catch (err) {
    console.error("❌ 修改状态失败：", err);
    return NextResponse.json({ ok: false, msg: "服务器错误" }, { status: 500 });
  }
}
