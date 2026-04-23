// src/app/api/admin/news-basket/route.ts
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { normalizeSpecText, normalizeWarehouseName } from "@/lib/news-basket";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type BasketRow = {
  id: number;
  productType: string;
  specText: string;
  warehouseName: string;
  sourceKey: string;
  sourceName: string | null;
  note: string | null;
  enabled: number | boolean;
  useForNews: number | boolean;
  useForMarket: number | boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
};

function toStr(v: unknown) {
  return String(v ?? "").trim();
}

function toNum(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toBool(v: unknown, fallback = true) {
  if (typeof v === "boolean") return v;
  const s = String(v ?? "")
    .trim()
    .toLowerCase();
  if (["1", "true", "yes", "y"].includes(s)) return true;
  if (["0", "false", "no", "n"].includes(s)) return false;
  return fallback;
}

function noStoreJson(data: unknown, init?: number | ResponseInit) {
  const res = NextResponse.json(data, init as ResponseInit);
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.headers.set("Pragma", "no-cache");
  res.headers.set("Expires", "0");
  return res;
}

function parseId(req: NextRequest) {
  const id = toNum(new URL(req.url).searchParams.get("id"), NaN);
  return Number.isFinite(id) && id > 0 ? id : null;
}

function normalizeOutput(row: BasketRow) {
  return {
    id: Number(row.id),
    productType: String(row.productType || ""),
    specText: String(row.specText || ""),
    warehouseName: String(row.warehouseName || ""),
    sourceKey: String(row.sourceKey || ""),
    sourceName: row.sourceName ? String(row.sourceName) : "",
    note: row.note ? String(row.note) : "",
    enabled: row.enabled === true || Number(row.enabled) === 1,
    useForNews: row.useForNews === true || Number(row.useForNews) === 1,
    useForMarket: row.useForMarket === true || Number(row.useForMarket) === 1,
    sortOrder: Number(row.sortOrder || 0),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);

    const productType = toStr(searchParams.get("productType"));
    const enabledRaw = toStr(searchParams.get("enabled"));
    const usage = toStr(searchParams.get("usage"));
    const q = toStr(searchParams.get("q"));
    const take = Math.min(Math.max(toNum(searchParams.get("take"), 50), 1), 200);
    const skip = Math.max(toNum(searchParams.get("skip"), 0), 0);

    const whereList: Prisma.Sql[] = [];
    if (productType) whereList.push(Prisma.sql`productType = ${productType}`);

    if (enabledRaw === "true" || enabledRaw === "1") whereList.push(Prisma.sql`enabled = 1`);
    if (enabledRaw === "false" || enabledRaw === "0") whereList.push(Prisma.sql`enabled = 0`);
    if (usage === "news") whereList.push(Prisma.sql`use_for_news = 1`);
    if (usage === "market") whereList.push(Prisma.sql`use_for_market = 1`);
    if (usage === "both") whereList.push(Prisma.sql`use_for_news = 1 AND use_for_market = 1`);

    if (q) {
      const like = `%${q}%`;
      whereList.push(
        Prisma.sql`(
          specText LIKE ${like}
          OR sourceKey LIKE ${like}
          OR warehouseName LIKE ${like}
          OR note LIKE ${like}
        )`
      );
    }

    const whereSql = whereList.length
      ? Prisma.sql`WHERE ${Prisma.join(whereList, " AND ")}`
      : Prisma.empty;

    const rows = await prisma.$queryRaw<BasketRow[]>(Prisma.sql`
      SELECT
        id,
        productType,
        specText,
        warehouseName,
        sourceKey,
        sourceName,
        note,
        enabled,
        use_for_news AS useForNews,
        use_for_market AS useForMarket,
        sortOrder,
        createdAt,
        updatedAt
      FROM news_price_basket
      ${whereSql}
      ORDER BY sortOrder ASC, updatedAt DESC, id DESC
      LIMIT ${take} OFFSET ${skip}
    `);

    const totalRows = await prisma.$queryRaw<Array<{ total: number }>>(Prisma.sql`
      SELECT COUNT(*) AS total
      FROM news_price_basket
      ${whereSql}
    `);

    return noStoreJson({
      ok: true,
      items: (rows || []).map(normalizeOutput),
      total: Number(totalRows?.[0]?.total || 0),
    });
  } catch (error) {
    console.error("GET /api/admin/news-basket error:", error);
    return noStoreJson(
      { ok: false, error: error instanceof Error ? error.message : "查询失败" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    const productType = toStr(body.productType);
    const specText = normalizeSpecText(body.specText);
    const warehouseName = normalizeWarehouseName(body.warehouseName);

    if (!productType)
      return noStoreJson({ ok: false, error: "productType 不能为空" }, { status: 400 });
    if (!specText) return noStoreJson({ ok: false, error: "specText 不能为空" }, { status: 400 });
    if (!warehouseName) {
      return noStoreJson({ ok: false, error: "warehouseName 不能为空" }, { status: 400 });
    }

    const sourceKey = toStr(body.sourceKey) || "";
    const sourceName = toStr(body.sourceName) || null;
    const note = toStr(body.note) || null;
    const enabled = toBool(body.enabled, true);
    const useForNews = toBool(body.useForNews, true);
    const useForMarket = toBool(body.useForMarket, false);
    const sortOrder = toNum(body.sortOrder, 0);

    if (!useForNews && !useForMarket) {
      return noStoreJson({ ok: false, error: "用途至少选择一个：新闻或市场" }, { status: 400 });
    }

    await prisma.$executeRaw(Prisma.sql`
      INSERT INTO news_price_basket (
        productType,
        specText,
        warehouseName,
        sourceKey,
        sourceName,
        note,
        enabled,
        use_for_news,
        use_for_market,
        sortOrder,
        createdAt,
        updatedAt
      ) VALUES (
        ${productType},
        ${specText},
        ${warehouseName},
        ${sourceKey},
        ${sourceName},
        ${note},
        ${enabled ? 1 : 0},
        ${useForNews ? 1 : 0},
        ${useForMarket ? 1 : 0},
        ${sortOrder},
        NOW(),
        NOW()
      )
    `);

    return noStoreJson({ ok: true, message: "新增成功" });
  } catch (error) {
    console.error("POST /api/admin/news-basket error:", error);
    return noStoreJson(
      { ok: false, error: error instanceof Error ? error.message : "新增失败" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const id = parseId(req);
    if (!id) return noStoreJson({ ok: false, error: "缺少或无效 id" }, { status: 400 });

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    const patchList: Prisma.Sql[] = [];

    if (body.productType !== undefined) {
      const productType = toStr(body.productType);
      if (!productType) {
        return noStoreJson({ ok: false, error: "productType 不能为空" }, { status: 400 });
      }
      patchList.push(Prisma.sql`productType = ${productType}`);
    }

    if (body.specText !== undefined) {
      const specText = normalizeSpecText(body.specText);
      if (!specText) return noStoreJson({ ok: false, error: "specText 不能为空" }, { status: 400 });
      patchList.push(Prisma.sql`specText = ${specText}`);
    }

    if (body.warehouseName !== undefined) {
      const warehouseName = normalizeWarehouseName(body.warehouseName);
      if (!warehouseName) {
        return noStoreJson({ ok: false, error: "warehouseName 不能为空" }, { status: 400 });
      }
      patchList.push(Prisma.sql`warehouseName = ${warehouseName}`);
    }

    if (body.sourceKey !== undefined)
      patchList.push(Prisma.sql`sourceKey = ${toStr(body.sourceKey) || ""}`);
    if (body.sourceName !== undefined)
      patchList.push(Prisma.sql`sourceName = ${toStr(body.sourceName) || null}`);
    if (body.note !== undefined) patchList.push(Prisma.sql`note = ${toStr(body.note) || null}`);
    if (body.enabled !== undefined)
      patchList.push(Prisma.sql`enabled = ${toBool(body.enabled, true) ? 1 : 0}`);
    const nextUseForNews =
      body.useForNews !== undefined ? toBool(body.useForNews, true) : undefined;
    const nextUseForMarket =
      body.useForMarket !== undefined ? toBool(body.useForMarket, false) : undefined;

    if (nextUseForNews !== undefined) {
      patchList.push(Prisma.sql`use_for_news = ${nextUseForNews ? 1 : 0}`);
    }
    if (nextUseForMarket !== undefined) {
      patchList.push(Prisma.sql`use_for_market = ${nextUseForMarket ? 1 : 0}`);
    }

    if (nextUseForNews !== undefined || nextUseForMarket !== undefined) {
      const currentRows = await prisma.$queryRaw<
        Array<{ useForNews: number; useForMarket: number }>
      >(
        Prisma.sql`
          SELECT use_for_news AS useForNews, use_for_market AS useForMarket
          FROM news_price_basket
          WHERE id = ${id}
          LIMIT 1
        `
      );
      const current = currentRows[0];
      if (!current) {
        return noStoreJson({ ok: false, error: "记录不存在" }, { status: 404 });
      }
      const finalUseForNews =
        nextUseForNews !== undefined ? nextUseForNews : Number(current.useForNews) === 1;
      const finalUseForMarket =
        nextUseForMarket !== undefined ? nextUseForMarket : Number(current.useForMarket) === 1;
      if (!finalUseForNews && !finalUseForMarket) {
        return noStoreJson({ ok: false, error: "用途至少选择一个：新闻或市场" }, { status: 400 });
      }
    }
    if (body.sortOrder !== undefined)
      patchList.push(Prisma.sql`sortOrder = ${toNum(body.sortOrder, 0)}`);

    if (!patchList.length) {
      return noStoreJson({ ok: false, error: "没有可更新字段" }, { status: 400 });
    }

    patchList.push(Prisma.sql`updatedAt = NOW()`);

    await prisma.$executeRaw(Prisma.sql`
      UPDATE news_price_basket
      SET ${Prisma.join(patchList, ", ")}
      WHERE id = ${id}
    `);

    return noStoreJson({ ok: true, message: "更新成功" });
  } catch (error) {
    console.error("PATCH /api/admin/news-basket error:", error);
    return noStoreJson(
      { ok: false, error: error instanceof Error ? error.message : "更新失败" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = parseId(req);
    if (!id) return noStoreJson({ ok: false, error: "缺少或无效 id" }, { status: 400 });

    await prisma.$executeRaw(Prisma.sql`DELETE FROM news_price_basket WHERE id = ${id}`);
    return noStoreJson({ ok: true, message: "删除成功" });
  } catch (error) {
    console.error("DELETE /api/admin/news-basket error:", error);
    return noStoreJson(
      { ok: false, error: error instanceof Error ? error.message : "删除失败" },
      { status: 500 }
    );
  }
}
