// ✅ 文件路径：src/app/api/admin/finance/list/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function GET() {
  try {
    // ✅ 取财务记录
    const records = await prisma.financerecord.findMany({
      orderBy: { record_date: "desc" },
    });

    return NextResponse.json({ success: true, records });
  } catch (err: any) {
    console.error("Finance List Error:", err);
    const errorMessage =
      err instanceof Error ? (err instanceof Error ? err.message : String(err)) : "Unknown error";
    return NextResponse.json({ success: false, error: errorMessage });
  } finally {
    await prisma.$disconnect();
  }
}
