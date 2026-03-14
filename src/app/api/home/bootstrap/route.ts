import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getDB } from "@/lib/db";
import { BASE_PRICE_PRODUCTS, PRODUCT_CATALOG } from "@/lib/productCatalog";
import { parseSpecWT } from "@/lib/pricing/unifiedSnapshot";
import type { HomePriceRow } from "@/app/HomeClient";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AnyRow = Record<string, unknown>;
type DbQueryResult = [unknown[], unknown];
type DbLike = {
  query: (sql: string, params: unknown[]) => Promise<DbQueryResult>;
};
type HomeProject = {
  id: number;
  name: string;
  summary: string | null;
  mainImageUrl: string | null;
  href: string;
  code: string;
  slug?: string | null;
};
type ProductTypeMapItem = {
  id: number;
  name: string;
  slug: string | null;
  productType: string | null;
  main_image: string | null;
  href: string;
};
type SnapshotRow = {
  productId: number;
  productName: string;
  productType: string;
  key: string;
  spec: string;
  taxPrice: number | null;
  netPrice: number | null;
  factory: string | null;
  updatedAt: string | null;
  href: string;
  width: number | null;
  thickness: number | null;
  material: string | null;
};

async function safeQuery(db: DbLike, sql: string, params: unknown[] = []) {
  try {
    const [rows] = await db.query(sql, params);
    return (rows || []) as AnyRow[];
  } catch (error) {
    console.error("[home/bootstrap] safeQuery failed", {
      sql: sql.replace(/\s+/g, " ").trim().slice(0, 220),
      error: error instanceof Error ? error.message : String(error),
    });
    return [] as AnyRow[];
  }
}

async function safeQueryProduct(db: DbLike, sqlProduct: string, params: unknown[] = []) {
  const rows1 = await safeQuery(db, sqlProduct, params);
  if (rows1.length > 0) return rows1;

  const sqlLower = sqlProduct.replace(/\bProduct\b/g, "product");
  if (sqlLower === sqlProduct) return rows1;
  return await safeQuery(db, sqlLower, params);
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function pick<T>(row: AnyRow, keys: string[], fallback: T): T {
  for (const k of keys) {
    const v = row?.[k];
    if (v !== undefined && v !== null && v !== "") return v as T;
  }
  return fallback;
}

function toNumber(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function passthroughUrl(u: string | null | undefined) {
  return u || null;
}

function asNum(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function modeThickness(list: number[]) {
  const m = new Map<string, number>();
  for (const t of list) {
    const k = String(t);
    m.set(k, (m.get(k) || 0) + 1);
  }
  let bestT: number | null = null;
  let bestC = -1;
  for (const [k, c] of m.entries()) {
    const t = Number(k);
    if (c > bestC) {
      bestC = c;
      bestT = t;
    }
  }
  return bestT;
}
function maxThickness(list: number[]) {
  let mx: number | null = null;
  for (const t of list) {
    if (!Number.isFinite(t)) continue;
    if (mx == null || t > mx) mx = t;
  }
  return mx;
}

function pickSnapshotKey(row: AnyRow): string {
  const k = String(
    row?.key ??
      row?.k ??
      row?.rowKey ??
      row?.row_key ??
      row?.favoriteKey ??
      row?.favorite_key ??
      row?.keyValue ??
      row?.key_value ??
      ""
  ).trim();
  return k;
}

function parseWTAny(row: AnyRow): { width: number | null; thickness: number | null } {
  const w0 = row?.width ?? row?.stripWidth ?? row?.w;
  const t0 = row?.thickness ?? row?.t;

  const wn = Number(w0);
  const tn = Number(t0);

  const hasW = Number.isFinite(wn) && wn > 0;
  const hasT = Number.isFinite(tn) && tn > 0;

  if (hasW || hasT) {
    return {
      width: hasW ? wn : null,
      thickness: hasT ? tn : null,
    };
  }

  const spec = String(row?.spec ?? "").trim();
  if (!spec) return { width: null, thickness: null };

  try {
    const p = parseSpecWT(spec);
    const w = p?.w != null ? Number(p.w) : null;
    const t = p?.t != null ? Number(p.t) : null;
    if ((w != null && Number.isFinite(w) && w > 0) || (t != null && Number.isFinite(t) && t > 0)) {
      return {
        width: w != null && Number.isFinite(w) && w > 0 ? w : null,
        thickness: t != null && Number.isFinite(t) && t > 0 ? t : null,
      };
    }
  } catch {}

  const s = spec.replace(/[xX＊*]/g, "×");
  const parts = s
    .split("×")
    .map((x) => x.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    const first = Number(parts[0]);
    const last = Number(parts[parts.length - 1]);
    return {
      width: Number.isFinite(first) && first > 0 ? first : null,
      thickness: Number.isFinite(last) && last > 0 ? last : null,
    };
  }

  return { width: null, thickness: null };
}

async function loadHomeProjects(db: DbLike, limit = 6): Promise<HomeProject[]> {
  const projectRows = await safeQuery(
    db,
    `
    SELECT id, title, summary, heroImage, heroImageThumb, code, isPublished
    FROM Project
    WHERE isPublished = 1
    ORDER BY id DESC
    LIMIT ${limit}
    `
  );

  if (projectRows.length > 0) {
    return projectRows.map((p) => {
      const id = toNumber(p.id);
      const name = pick<string>(p, ["title"], `项目-${id}`);
      const summary = pick<string | null>(p, ["summary"], null);
      const code = pick<string>(p, ["code"], `project-${id}`);
      const heroImage = pick<string | null>(p, ["heroImage"], null);
      const heroImageThumb = pick<string | null>(p, ["heroImageThumb"], null);

      return {
        id,
        name,
        summary,
        mainImageUrl: passthroughUrl(heroImageThumb || heroImage),
        href: `/projects/${encodeURIComponent(code)}`,
        code,
      };
    });
  }

  const productRows =
    (await safeQueryProduct(
      db,
      `
      SELECT *
      FROM Product
      WHERE (productType LIKE 'project\\_%' OR product_type LIKE 'project\\_%')
      ORDER BY id DESC
      LIMIT ${limit}
      `
    )) || [];

  let rows = productRows;

  if (rows.length === 0) {
    rows =
      (await safeQueryProduct(
        db,
        `SELECT * FROM Product WHERE (show_on_home = 1 OR is_home = 1) ORDER BY id DESC LIMIT ${limit}`
      )) || [];
  }

  if (rows.length === 0) {
    rows =
      (await safeQueryProduct(
        db,
        `SELECT * FROM Product WHERE (featured = 1 OR is_featured = 1) ORDER BY id DESC LIMIT ${limit}`
      )) || [];
  }

  if (rows.length === 0) {
    rows =
      (await safeQueryProduct(
        db,
        `SELECT * FROM Product WHERE (main_image IS NOT NULL AND main_image <> '') ORDER BY id DESC LIMIT ${limit}`
      )) || [];
  }

  return rows.map((p) => {
    const id = toNumber(p.id);
    const slug = pick<string | null>(p, ["slug"], null);
    const name = pick<string>(p, ["name", "title"], `产品-${id}`);

    const summary = pick<string | null>(
      p,
      ["summary", "sub_title", "subtitle", "short_desc", "brief", "desc_short"],
      null
    );

    const rawMainImage = pick<string | null>(
      p,
      [
        "main_image_thumb",
        "mainImageThumb",
        "main_image_thumb_url",
        "main_image",
        "mainImage",
        "main_image_url",
        "image_url",
        "cover",
        "cover_url",
      ],
      null
    );

    const productType = pick<string | null>(p, ["productType", "product_type"], null);
    const code = String(productType || slug || "").trim();

    const href = code
      ? `/projects/${encodeURIComponent(code)}`
      : slug
        ? `/products/${slug}`
        : `/products/p-${id}`;

    return {
      id,
      name,
      slug,
      summary,
      mainImageUrl: passthroughUrl(rawMainImage),
      href,
      code,
    };
  });
}

async function loadHomeProjectsByPrisma(limit = 6): Promise<HomeProject[]> {
  try {
    const rows = await prisma.project.findMany({
      where: { isPublished: true },
      orderBy: [{ sort: "asc" }, { updatedAt: "desc" }],
      take: limit,
      select: {
        id: true,
        code: true,
        title: true,
        summary: true,
        heroImage: true,
        heroImageThumb: true,
      },
    });

    return rows.map((row) => ({
      id: row.id,
      name: row.title,
      summary: row.summary || null,
      mainImageUrl: passthroughUrl(row.heroImageThumb || row.heroImage),
      href: `/projects/${encodeURIComponent(row.code)}`,
      code: row.code,
    }));
  } catch (error) {
    console.error("[home/bootstrap] prisma project fallback failed", getErrorMessage(error));
    return [];
  }
}

export async function GET() {
  let db: DbLike | null = null;
  try {
    db = (await getDB()) as DbLike;
  } catch (error) {
    console.error("[home/bootstrap] getDB failed", getErrorMessage(error));
  }

  let projects: HomeProject[] = [];
  try {
    if (db) {
      projects = await loadHomeProjects(db, 6);
    }
    if (!projects.length) {
      projects = await loadHomeProjectsByPrisma(6);
    }
  } catch (error) {
    console.error("[home/bootstrap] load projects failed", getErrorMessage(error));
    if (!projects.length) {
      projects = await loadHomeProjectsByPrisma(6);
    }
  }

  try {
    const baseCodes = (BASE_PRICE_PRODUCTS || [])
      .map((x) => String((x as { code?: string | null })?.code || "").trim())
      .filter(Boolean);

    const productTypeMap = new Map<string, ProductTypeMapItem>();

    if (db && baseCodes.length > 0) {
      const placeholders = baseCodes.map(() => "?").join(",");

      const baseProductRows =
        (await safeQueryProduct(
          db,
          `
          SELECT id, name, title, slug, productType, product_type,
                 main_image_thumb, mainImageThumb, main_image_thumb_url,
                 main_image, mainImage, main_image_url, image_url, cover, cover_url
          FROM Product
          WHERE (productType IN (${placeholders}) OR product_type IN (${placeholders}))
          `,
          [...baseCodes, ...baseCodes]
        )) || [];

      for (const p of baseProductRows) {
        const productType = pick<string | null>(p, ["productType", "product_type"], null);
        if (!productType) continue;

        const id = toNumber(p.id);
        const slug = pick<string | null>(p, ["slug"], null);
        const name = pick<string>(p, ["name", "title"], `产品-${id}`);
        const rawMainImage = pick<string | null>(
          p,
          [
            "main_image_thumb",
            "mainImageThumb",
            "main_image_thumb_url",
            "main_image",
            "mainImage",
            "main_image_url",
            "image_url",
            "cover",
            "cover_url",
          ],
          null
        );

        productTypeMap.set(String(productType).trim(), {
          id,
          name,
          slug,
          productType,
          main_image: passthroughUrl(rawMainImage),
          href: slug ? `/products/${slug}` : `/products/p-${id}`,
        });
      }
    }

    const catalogLabelMap = new Map<string, string>();
    for (const c of PRODUCT_CATALOG) catalogLabelMap.set(c.code, c.label);

    const anchorMap = new Map<string, number>();
    for (const p of BASE_PRICE_PRODUCTS || []) {
      const code = String((p as { code?: string | null })?.code || "").trim();
      const anchor = Number((p as { anchorThickness?: number | string | null })?.anchorThickness);
      if (code && Number.isFinite(anchor) && anchor > 0) anchorMap.set(code, anchor);
    }

    const orderedTypes = (BASE_PRICE_PRODUCTS || [])
      .map((p) => String((p as { code?: string | null })?.code || "").trim())
      .filter(Boolean);

    const flatRows = await prisma.productpriceflat.findMany({
      where: { productType: { in: orderedTypes } },
      orderBy: { updatedAt: "desc" },
      take: 4000,
      select: {
        productType: true,
        spec: true,
        thickness: true,
        material: true,
        priceTax: true,
        priceNet: true,
        updatedAt: true,
        warehouseName: true,
        sourceName: true,
        key: true,
      },
    });

    const unified: AnyRow[] = flatRows.map((r) => ({
      productType: r.productType,
      spec: r.spec,
      thickness: r.thickness,
      material: r.material,
      priceTax: r.priceTax,
      priceNet: r.priceNet,
      updatedAt: r.updatedAt,
      warehouseName: r.warehouseName,
      factory: r.sourceName || null,
      key: r.key,
    }));

    const priceRowsRaw = (unified || [])
      .map((row) => {
        const rowAny = row as AnyRow;
        const productType = String(rowAny?.productType || rowAny?.code || "").trim();
        if (!productType) return null;
        if (orderedTypes.length && !orderedTypes.includes(productType)) return null;

        const prod = productTypeMap.get(productType) || null;
        const productId = prod?.id ? toNumber(prod.id) : 0;
        const productName = prod?.name || catalogLabelMap.get(productType) || productType;
        const href = prod?.href || `/prices?code=${encodeURIComponent(productType)}`;
        const specText = String(rowAny?.spec ?? "—");

        const wt = parseWTAny(row);
        const width = wt.width;
        const thickness = wt.thickness;

        const realKey = (() => {
          const k1 = String(rowAny?.key ?? "").trim();
          if (k1) return k1;

          const k2 = String(
            rowAny?.k ?? rowAny?.keyValue ?? rowAny?.rowKey ?? ""
          ).trim();
          if (k2) return k2;

          const k3 = String(pickSnapshotKey(row) ?? "").trim();
          if (k3) return k3;

          const mat = rowAny?.material
            ? String(rowAny.material)
                .trim()
                .toUpperCase()
            : "";
          const sp = String(rowAny?.spec ?? "").trim();
          const t = thickness != null ? String(thickness).trim() : "";
          return [productType, sp, t, mat].filter(Boolean).join("|");
        })();

        const taxVal =
          rowAny?.priceTax ?? rowAny?.taxPrice ?? rowAny?.tax_price ?? rowAny?.price_tax;
        const netVal =
          rowAny?.priceNet ?? rowAny?.netPrice ?? rowAny?.net_price ?? rowAny?.price_net;

        const taxPriceNum = Number(taxVal);
        const netPriceNum = netVal == null ? null : Number(netVal);

        return {
          productId,
          productName,
          productType,
          key: realKey,
          spec: specText,
          taxPrice: Number.isFinite(taxPriceNum) ? taxPriceNum : null,
          netPrice: netVal == null ? null : Number.isFinite(netPriceNum) ? netPriceNum : null,
          factory: rowAny?.factory || null,
          updatedAt: (() => {
            const raw = rowAny?.updatedAt || rowAny?.updated_at || rowAny?.asOf || null;
            if (!raw) return null;
            try {
              const d = raw instanceof Date ? raw : new Date(raw as string | number);
              return Number.isNaN(d.getTime()) ? null : d.toISOString();
            } catch {
              return null;
            }
          })(),
          href,
          width,
          thickness,
          material: rowAny?.material ? String(rowAny.material) : null,
        };
      })
      .filter((x): x is SnapshotRow => {
        if (!x) return false;
        if (x.taxPrice == null) return false;
        return true;
      });

    const groupMap = new Map<string, SnapshotRow[]>();
    for (const r of priceRowsRaw) {
      const k = String(r.productType || "");
      if (!groupMap.has(k)) groupMap.set(k, []);
      groupMap.get(k)!.push(r);
    }

    const finalRows: SnapshotRow[] = [];

    for (const pt of orderedTypes) {
      const items = groupMap.get(pt) || [];
      if (!items.length) continue;

      const allT = items
        .map((x) => asNum(x.thickness))
        .filter((n): n is number => n != null && n > 0);

      const mxT = maxThickness(allT);
      const anchor = anchorMap.get(pt) ?? mxT ?? modeThickness(allT) ?? null;

      let filtered =
        anchor != null
          ? items.filter((x) => {
              const t = asNum(x.thickness);
              return t != null && t > 0 && t <= anchor + 1e-6;
            })
          : items.slice(0);

      if (mxT != null && mxT > 0) {
        const hasMax = filtered.some(
          (x) => Math.abs((asNum(x.thickness) ?? -1) - mxT) < 1e-6
        );
        if (!hasMax) {
          const maxOnes = items.filter(
            (x) => Math.abs((asNum(x.thickness) ?? -1) - mxT) < 1e-6
          );
          filtered = [...maxOnes, ...filtered];
        }
      }

      const seen = new Set<string>();
      filtered = filtered.filter((x) => {
        const k = String(x.key || "").trim();
        if (!k) return false;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });

      finalRows.push(...filtered.slice(0, 20));
    }

    const priceRows: HomePriceRow[] =
      finalRows.length > 0
        ? finalRows.map((x) => ({ ...x, __sorted: true }))
        : priceRowsRaw.map((x) => ({ ...x, __sorted: true }));

    return NextResponse.json({ ok: true, priceRows, projects });
  } catch (error) {
    console.error("[home/bootstrap] build response failed", getErrorMessage(error));
    return NextResponse.json(
      {
        ok: false,
        priceRows: [],
        projects,
        error: getErrorMessage(error),
      },
      { status: 500 }
    );
  }
}
