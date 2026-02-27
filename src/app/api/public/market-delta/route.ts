// src/app/api/public/market-delta/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toStr(v: unknown) {
  return String(v ?? "").trim();
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const productType = toStr(searchParams.get("productType"));
    const warehouseName = toStr(searchParams.get("warehouseName"));

    if (!productType) {
      return NextResponse.json({ ok: false, msg: "缺少 productType" }, { status: 400 });
    }

    const whFilter = warehouseName
      ? Prisma.sql`AND TRIM(warehouseName) = TRIM(${warehouseName})`
      : Prisma.empty;

    // ✅ 按北京时间(UTC+8)计算“今天”区间，避免服务器/DB 时区差异
    const now = new Date();
    const chinaNow = new Date(now.getTime() + 8 * 60 * 60 * 1000);
    const chinaYear = chinaNow.getUTCFullYear();
    const chinaMonth = chinaNow.getUTCMonth();
    const chinaDate = chinaNow.getUTCDate();
    const todayStartMs = Date.UTC(chinaYear, chinaMonth, chinaDate) - 8 * 60 * 60 * 1000;
    const todayEndMs = todayStartMs + 24 * 60 * 60 * 1000;
    const todayStart = new Date(todayStartMs);
    const todayEnd = new Date(todayEndMs);

    const todayRows = await prisma.$queryRaw<
      Array<{ basePrice: number; snapshotAt: Date; warehouseName: string | null }>
    >(Prisma.sql`
      SELECT basePrice, snapshotAt, warehouseName
      FROM market_base_price_snapshot
      WHERE productType = ${productType}
        AND snapshotAt >= ${todayStart}
        AND snapshotAt < ${todayEnd}
        ${whFilter}
      ORDER BY snapshotAt DESC
      LIMIT 1
    `);

    if (!todayRows.length) {
      return NextResponse.json({ ok: true, hasToday: false });
    }

    const today = todayRows[0];

    const prevRows = await prisma.$queryRaw<
      Array<{ basePrice: number; snapshotAt: Date; warehouseName: string | null }>
    >(Prisma.sql`
      SELECT basePrice, snapshotAt, warehouseName
      FROM market_base_price_snapshot
      WHERE productType = ${productType}
        AND snapshotAt < ${todayStart}
        ${whFilter}
      ORDER BY snapshotAt DESC
      LIMIT 1
    `);

    if (!prevRows.length) {
      return NextResponse.json({
        ok: true,
        hasToday: true,
        todayPrice: Number(today.basePrice),
        todayAt: today.snapshotAt,
        prevPrice: null,
        prevAt: null,
        delta: null,
      });
    }

    const prev = prevRows[0];
    const delta = Number(today.basePrice) - Number(prev.basePrice);

    return NextResponse.json({
      ok: true,
      hasToday: true,
      todayPrice: Number(today.basePrice),
      todayAt: today.snapshotAt,
      prevPrice: Number(prev.basePrice),
      prevAt: prev.snapshotAt,
      delta,
    });
  } catch (err: unknown) {
    console.error("market-delta error:", err);
    return NextResponse.json(
      { ok: false, msg: err instanceof Error ? err.message : "服务器错误" },
      { status: 500 }
    );
  }
}
