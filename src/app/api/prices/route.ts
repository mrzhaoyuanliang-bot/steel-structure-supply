// src/app/api/prices/route.ts
import { NextResponse } from "next/server";
import { getDB } from "@/lib/db";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const product = searchParams.get("product")?.trim() || "";

    let isLoggedIn = false;
    try {
      const u = await getUserFromRequest();
      const userId =
        typeof u === "object" && u !== null ? (u as Record<string, unknown>).id : undefined;
      isLoggedIn = !!userId;
    } catch {
      const cookie = req.headers.get("cookie") || "";
      isLoggedIn = cookie.split(";").some((c) => c.trim().startsWith("gxt_user="));
    }

    const db = await getDB();

    let sql = `
      SELECT 
        product_name, specification, thickness, tax_price, net_price, factory, update_time
      FROM ProductPrice
    `;

    const params: unknown[] = [];

    if (product) {
      sql += `
        WHERE product_name LIKE ? 
           OR product_name LIKE ? 
      `;
      params.push(`%${product}%`, `%方管%`);
    }

    sql += ` ORDER BY update_time DESC LIMIT 100`;

    const result = (await db.query(sql, params)) as unknown;
    const rows = Array.isArray(result) ? result[0] : null;
    await db.end();

    const safeRows = Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [];

    // ✅ 未登录：不含税价置空（前端就不会显示）
    if (!isLoggedIn) {
      return NextResponse.json(
        safeRows.map((r) => ({
          ...r,
          net_price: null,
        }))
      );
    }

    return NextResponse.json(safeRows);
  } catch (error: unknown) {
    console.error("❌ 获取价格表出错:", error);
    return NextResponse.json(
      { error: "服务器错误", detail: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
