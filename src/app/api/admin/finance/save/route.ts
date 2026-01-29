// src/app/api/admin/finance/save/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const { category, type, amount, currency, record_date, remark, file_url, source, productId } =
      body;

    if (!category || !amount) {
      return NextResponse.json({ error: "缺少必要字段（category 或 amount）" }, { status: 400 });
    }

    const newRecord = await prisma.financerecord.create({
      data: {
        category,
        type: type || (null as any),
        amount: parseFloat(amount),
        currency: currency || ("CNY" as any),
        record_date: record_date ? new Date(record_date) : new Date(),
        remark: remark || (null as any),
        file_url: file_url || (null as any),
        source: source || ("system" as any),
        productId: productId || (null as any),
        // ⚠️ 注意：不用传 updatedAt，会自动填充
      },
    });

    return NextResponse.json({
      success: true,
      message: "财务记录已成功保存",
      record: newRecord,
    });
  } catch (err: any) {
    console.error("Finance Save Error:", err);
    const errorMessage =
      err instanceof Error ? (err instanceof Error ? err.message : String(err)) : "保存失败";
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
