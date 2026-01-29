import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
export const runtime = "nodejs";

/* ======================================================
   GET：获取所有品类利润
====================================================== */
export async function GET() {
  try {
    const rows = await prisma.profit_rules.findMany({
      orderBy: { updatedAt: "desc" },
    });

    // ⭐ 转成前端使用的字段格式
    const mapped = rows.map((r) => ({
      productType: r.productType,
      profit_with_tax: r.profitWithTax, // 👈 转换字段名
      profit_without_tax: r.profitWithoutTax, // 👈 转换字段名
      updatedAt: r.updatedAt,
    }));

    return NextResponse.json({ ok: true, items: mapped });
  } catch (err) {
    console.error("❌ GET profit rules error:", err);
    return NextResponse.json({ ok: false, error: "读取利润失败" }, { status: 500 });
  }
}

/* ======================================================
   POST：新增 or 更新（保证唯一 productType）
====================================================== */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { productType, profit_with_tax, profit_without_tax } = body;

    if (!productType) {
      return NextResponse.json({ ok: false, error: "缺少 productType" }, { status: 400 });
    }

    // 数值转换
    const p1 = Number(profit_with_tax || 0);
    const p2 = Number(profit_without_tax || 0);

    // 检查是否存在
    const exist = await prisma.profit_rules.findUnique({
      where: { productType },
    });

    if (exist) {
      // 更新
      await prisma.profit_rules.update({
        where: { productType },
        data: {
          profitWithTax: p1, // 👈 正确字段
          profitWithoutTax: p2, // 👈 正确字段
        },
      });

      return NextResponse.json({ ok: true, updated: true });
    }

    // 创建
    await prisma.profit_rules.create({
      data: {
        productType,
        profitWithTax: p1, // 👈 正确字段
        profitWithoutTax: p2, // 👈 正确字段
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("❌ POST profit rules error:", err);
    return NextResponse.json({ ok: false, error: "保存利润失败" }, { status: 500 });
  }
}

/* ======================================================
   DELETE 删除某品类利润
====================================================== */
export async function DELETE(req: Request) {
  try {
    const body = await req.json();
    const { productType } = body;

    if (!productType) {
      return NextResponse.json({ ok: false, error: "缺少 productType" }, { status: 400 });
    }

    await prisma.profit_rules.delete({
      where: { productType },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("❌ DELETE profit rules error:", err);
    return NextResponse.json({ ok: false, error: "删除失败" }, { status: 500 });
  }
}
