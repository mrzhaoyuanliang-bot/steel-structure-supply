import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || "10") || 10));
    const search = (searchParams.get("search") || searchParams.get("q") || "").trim();
    const where = search
      ? { OR: [{ phone: { contains: search } }, { message: { contains: search } }] }
      : {};

    const [items, total] = await Promise.all([
      prisma.contactRequest.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: "desc" },
      }),
      prisma.contactRequest.count({ where }),
    ]);

    const response = NextResponse.json({ ok: true, items, total, page, pageSize });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("获取联系请求失败:", error);
    return NextResponse.json({ ok: false, msg: "服务器错误" }, { status: 500 });
  }
}
