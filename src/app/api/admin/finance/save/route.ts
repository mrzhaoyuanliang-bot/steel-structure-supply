// src/app/api/admin/finance/save/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import { parseBusinessDate } from "@/lib/date";

const prisma = new PrismaClient();

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const bodyRecord =
      body && typeof body === "object" ? (body as Record<string, unknown>) : {};

    const {
      category,
      type,
      amount,
      currency,
      record_date,
      remark,
      file_url,
      source,
      productId,
    } = bodyRecord;

    if (!category || !amount) {
      return NextResponse.json({ error: "缺少必要字段（category 或 amount）" }, { status: 400 });
    }

    const recordDate = record_date ? parseBusinessDate(record_date) : new Date();
    if (!recordDate) {
      return NextResponse.json({ error: "record_date 格式无效" }, { status: 400 });
    }

    const newRecord = await prisma.financerecord.create({
      data: {
        category: String(category),
        type: type ? String(type) : null,
        amount: parseFloat(String(amount)),
        currency: currency ? String(currency) : "CNY",
        record_date: recordDate,
        remark: remark ? String(remark) : null,
        file_url: file_url ? String(file_url) : null,
        source: source ? String(source) : "system",
        productId: productId ? Number(productId) : null,
        // ⚠️ 注意：不用传 updatedAt，会自动填充
      },
    });

    return NextResponse.json({
      success: true,
      message: "财务记录已成功保存",
      record: newRecord,
    });
  } catch (err) {
    console.error("Finance Save Error:", err);
    const errorMessage = err instanceof Error ? err.message : "保存失败";
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
