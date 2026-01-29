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
      isLoggedIn = !!(u as any)?.id;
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

    const params: any[] = [];

    if (product) {
      sql += `
        WHERE product_name LIKE ? 
           OR product_name LIKE ? 
      `;
      params.push(`%${product}%`, `%方管%`);
    }

    sql += ` ORDER BY update_time DESC LIMIT 100`;

    const [rows]: any = await db.query(sql, params);
    await db.end();

    const safeRows = Array.isArray(rows) ? rows : [];

    // ✅ 未登录：不含税价置空（前端就不会显示）
    if (!isLoggedIn) {
      return NextResponse.json(
        safeRows.map((r: any) => ({
          ...r,
          net_price: null,
        }))
      );
    }

    return NextResponse.json(safeRows);
  } catch (error) {
    console.error("❌ 获取价格表出错:", error);
    return NextResponse.json({ error: "服务器错误", detail: String(error) }, { status: 500 });
  }
}
