import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);

    const page = Number(searchParams.get("page") || 1);
    const pageSize = Number(searchParams.get("pageSize") || 10);
    const status = searchParams.get("status") || "all";
    const phone = searchParams.get("phone") || "";

    const where: Record<string, unknown> = {};

    if (status !== "all") where.status = status;
    if (phone) where.phone = { contains: phone };

    const total = await prisma.contactRequest.count({ where });

    const data = await prisma.contactRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return NextResponse.json({ ok: true, data, total });
  } catch (err: any) {
    console.error("后台获取咨询列表错误：", err);
    return NextResponse.json({ ok: false, msg: "服务器错误" }, { status: 500 });
  }
}
