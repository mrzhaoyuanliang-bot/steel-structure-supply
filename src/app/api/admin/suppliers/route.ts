import { NextRequest, NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
export const runtime = "nodejs";

/**
 * POST：新增 / 更新 供应商
 * body: { id?, name, shortName?, contactPhone?, warehouseName?, warehouseAddr?, latitude?, longitude?, isActive? }
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      id,
      name,
      shortName,
      contactPhone,
      warehouseName,
      warehouseAddr,
      latitude,
      longitude,
      isActive,
    } = body;

    if (!name) {
      return NextResponse.json({ ok: false, error: "缺少供应商名称" }, { status: 400 });
    }

    if (id) {
      await prisma.supplier.update({
        where: { id: Number(id) },
        data: {
          name,
          shortName,
          contactPhone,
          warehouseName,
          warehouseAddr,
          latitude: latitude != null ? Number(latitude) : undefined,
          longitude: longitude != null ? Number(longitude) : undefined,
          isActive: typeof isActive === "boolean" ? isActive : undefined,
        },
      });
    } else {
      await prisma.supplier.create({
        data: {
          name,
          shortName,
          contactPhone,
          warehouseName,
          warehouseAddr,
          latitude: latitude != null ? Number(latitude) : undefined,
          longitude: longitude != null ? Number(longitude) : undefined,
        },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("❌ save supplier error:", err);
    return NextResponse.json({ ok: false, error: "保存供应商失败" }, { status: 500 });
  }
}

/**
 * GET：供应商列表
 */
export async function GET() {
  try {
    const rows = await prisma.supplier.findMany({
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ ok: true, items: rows });
  } catch (err) {
    console.error("❌ get suppliers error:", err);
    return NextResponse.json({ ok: false, error: "读取供应商列表失败" }, { status: 500 });
  }
}

/**
 * DELETE：删除供应商
 * /api/admin/suppliers?id=123
 */
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const idParam = searchParams.get("id");
    const id = idParam ? Number(idParam) : NaN;

    if (!id || Number.isNaN(id)) {
      return NextResponse.json({ ok: false, error: "缺少 id" }, { status: 400 });
    }

    await prisma.supplier.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("❌ delete supplier error:", err);
    return NextResponse.json({ ok: false, error: "删除供应商失败" }, { status: 500 });
  }
}
