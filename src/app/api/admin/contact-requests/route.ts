// src/app/api/admin/contact-requests/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);

    const page = Number(searchParams.get("page") || "1");
    const pageSize = Number(searchParams.get("pageSize") || "10");
    const q = searchParams.get("q") || "";

    const skip = (page - 1) * pageSize;

    // 搜索条件
    const where = q
      ? {
          OR: [{ phone: { contains: q } }, { message: { contains: q } }],
        }
      : {};

    // 查询数据 + 总数
    const [items, total] = await Promise.all([
      prisma.contactRequest.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: "desc" },
      }),
      prisma.contactRequest.count({ where }),
    ]);

    return NextResponse.json({
      ok: true,
      items,
      total,
      page,
      pageSize,
    });
  } catch (err) {
    console.error("❌ 获取联系请求失败:", err);
    return NextResponse.json({ ok: false, msg: "服务器错误" }, { status: 500 });
  }
}
