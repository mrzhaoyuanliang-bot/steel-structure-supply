import { NextResponse, NextRequest } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
export const runtime = "nodejs";

type WeightRow = {
  side?: unknown;
  thickness?: unknown;
  weightPerMeter?: unknown;
};

const toNumber = (value: unknown, fallback = 0) => {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
};

/* ======================================================
   POST：批量保存支重矩阵
   逻辑：
   1. 接收前端传来的 productType 和 rows (包含 side, thickness, weight)
   2. 开启事务
   3. 删除该品类下旧的支重数据 (全量覆盖模式，防止残留)
   4. 批量插入新数据
====================================================== */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { productType, rows } = body;

    // 1. 基础校验
    if (!productType || !Array.isArray(rows)) {
      return NextResponse.json(
        { ok: false, error: "缺少必要字段 (productType 或 rows)" },
        { status: 400 }
      );
    }

    // 如果没数据，直接返回成功（视为空操作）
    if (rows.length === 0) {
      return NextResponse.json({ ok: true, message: "无数据需保存" });
    }

    console.log(`[WeightMatrix] 正在保存 ${productType}, 共 ${rows.length} 条数据...`);

    // 2. 事务处理
    await prisma.$transaction(async (tx) => {
      // Step A: 先删除该品类下的所有旧支重数据
      // 这样可以确保如果用户在前台删除了某个规格，数据库也会同步删除
      await tx.pipeWeightMatrix.deleteMany({
        where: { productType },
      });

      // Step B: 批量写入新数据
      // 注意：Prisma 的 createMany 非常快
      await tx.pipeWeightMatrix.createMany({
        data: (rows as WeightRow[]).map((r) => ({
          productType,
          side: toNumber(r.side),
          thickness: toNumber(r.thickness),
          weightPerMeter: toNumber(r.weightPerMeter),
        })),
      });
    });

    console.log("[WeightMatrix] 保存成功");
    return NextResponse.json({ ok: true, message: "支重保存成功" });
  } catch (err) {
    console.error("❌ [WeightMatrix] 保存失败:", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "未知错误",
      },
      { status: 500 }
    );
  }
}

/* ======================================================
   GET：读取支重矩阵
====================================================== */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const productType = searchParams.get("productType");

    if (!productType) {
      return NextResponse.json({ ok: false, error: "缺少 productType" }, { status: 400 });
    }

    const items = await prisma.pipeWeightMatrix.findMany({
      where: { productType },
      orderBy: [
        { side: "asc" }, // 按边长/外径排序
        { thickness: "asc" }, // 按厚度排序
      ],
    });

    return NextResponse.json({ ok: true, items });
  } catch (err) {
    console.error("❌ 读取失败:", err);
    return NextResponse.json({ ok: false, error: "服务器错误" }, { status: 500 });
  }
}

/* ======================================================
   DELETE：删除单条 (备用)
====================================================== */
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) return NextResponse.json({ ok: false, error: "缺少 ID" });

    await prisma.pipeWeightMatrix.delete({
      where: { id: Number(id) },
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "删除失败" }, { status: 500 });
  }
}
