import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const count = await prisma.contactRequest.count({ where: { status: "pending" } });
    const response = NextResponse.json({ ok: true, count });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("获取未处理询盘数量失败:", error);
    return NextResponse.json({ ok: false, count: 0, msg: "服务器错误" }, { status: 500 });
  }
}
