// src/app/api/home/snapshots/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { BASE_PRICE_PRODUCTS } from "@/lib/productCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

// ✅ 统一用 gxt_user 判断是否登录（与前端一致）
function isLoggedInByCookie(cookie: string) {
  if (!cookie) return false;
  // 匹配：gxt_user=xxx（不关心值）
  return /(?:^|;\s*)gxt_user=/.test(cookie);
}

function fmtNum(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  return String(n)
    .replace(/\.0+$/, "")
    .replace(/(\.\d*[1-9])0+$/, "$1");
}
function toNumOrNull(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function buildSpecLabel(productType: string, spec: unknown) {
  const specRecord = asRecord(spec);
  if (!specRecord) return "—";
  const t = specRecord.thickness || specRecord.t;
  const w = specRecord.width || specRecord.w;
  const h = specRecord.height || specRecord.h;
  const b = specRecord.wing || specRecord.b;
  const material = specRecord.material;
  const zinc = specRecord.zinc;
  const color = specRecord.color;

  let main = "";
  if (h != null && b != null && t != null) main = `${fmtNum(h)}×${fmtNum(b)}×${fmtNum(t)}`;
  else if (t != null && w != null) main = `${fmtNum(t)}×${fmtNum(w)}`;
  else if (t != null) main = `${fmtNum(t)}`;
  else main = "—";

  const parts: string[] = [main];
  if (material) parts.push(String(material));
  if (zinc != null && String(zinc).trim()) parts.push(`Z${fmtNum(zinc)}`);
  if (color) parts.push(String(color));
  return parts.join(" ");
}

function safeIsoDate(x: unknown): string | null {
  if (!x) return null;
  try {
    if (x instanceof Date) {
      if (Number.isNaN(x.getTime())) return null;
      return x.toISOString();
    }
    if (typeof x === "string" || typeof x === "number") {
      const d = new Date(x);
      if (Number.isNaN(d.getTime())) return null;
      return d.toISOString();
    }
    return null;
  } catch {
    return null;
  }
}

function parseSpecJson(raw: unknown): LooseRecord[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter((item) => !!asRecord(item)) as LooseRecord[];
  if (typeof raw === "string") {
    try {
      const j = JSON.parse(raw);
      return Array.isArray(j) ? (j as LooseRecord[]) : [];
    } catch {
      return [];
    }
  }
  const rawRecord = asRecord(raw);
  if (Array.isArray(rawRecord?.rows)) return rawRecord.rows as LooseRecord[];
  if (Array.isArray(rawRecord?.data)) return rawRecord.data as LooseRecord[];
  return [];
}

async function getHrefByProductType(types: string[]) {
  const list = await prisma.product.findMany({
    where: { productType: { in: types } },
    orderBy: { createdAt: "desc" },
    select: { id: true, slug: true, productType: true },
    take: 200,
  });

  const map = new Map<string, string>();
  for (const p of list) {
    if (!p.productType) continue;
    if (map.has(p.productType)) continue;
    const href = p.slug && p.slug.trim() ? `/products/${p.slug}` : `/products/p-${p.id}`;
    map.set(p.productType, href);
  }
  return map;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);

    const catRaw = (searchParams.get("cat") || "strip_hot").trim();
    const limitRaw = Number(searchParams.get("limit") || "20");
    const limit = Math.min(Math.max(Number.isFinite(limitRaw) ? limitRaw : 20, 1), 60);

    const cookie = req.headers.get("cookie") || "";
    const loggedIn = isLoggedInByCookie(cookie);

    const baseTypes = BASE_PRICE_PRODUCTS.map((p) => p.code);
    const cat = catRaw === "all" ? "all" : baseTypes.includes(catRaw) ? catRaw : "strip_hot";
    const targetTypes = cat === "all" ? baseTypes : [cat];

    const baseRows = await prisma.productbaseprice.findMany({
      where: { productType: { in: targetTypes } },
      orderBy: [{ updatedAt: "desc" }],
      select: {
        productType: true,
        factory: true,
        updatedAt: true,
        specGeneratedAt: true,
        specJson: true,
      },
      take: cat === "all" ? targetTypes.length * 8 : 20,
    });

    const latestByType = new Map<string, unknown>();
    for (const r of baseRows) {
      const t = String(r.productType || "");
      if (!t) continue;
      if (!latestByType.has(t)) latestByType.set(t, r);
    }

    const hrefMap = await getHrefByProductType(targetTypes);

    const perTypeLimit =
      cat === "all"
        ? Math.max(1, Math.min(10, Math.floor(limit / targetTypes.length) || 1))
        : limit;

    const items: LooseRecord[] = [];

    for (const t of targetTypes) {
      const base = latestByType.get(t);
      if (!base) continue;

      const baseRecord = asRecord(base);
      const specJson = parseSpecJson(baseRecord?.specJson);
      const list = specJson.length ? specJson.slice(0, perTypeLimit) : [null];

      for (const spec of list) {
        const specRecord = asRecord(spec);
        const taxPrice =
          specRecord?.costTaxIncluded != null ? Number(specRecord.costTaxIncluded) : null;

        // ✅ 核心：未登录一律不返回 netPrice
        const netPriceRaw = specRecord?.costNet != null ? Number(specRecord.costNet) : null;
        const netPrice = loggedIn && netPriceRaw && netPriceRaw > 0 ? netPriceRaw : null;

        const width = specRecord ? toNumOrNull(specRecord.width || specRecord.w) : null;
        const thickness = specRecord ? toNumOrNull(specRecord.thickness || specRecord.t) : null;
        const material = specRecord?.material != null ? String(specRecord.material) : null;

        items.push({
          productId: 0,
          productName: BASE_PRICE_PRODUCTS.find((p) => p.code === t)?.label || t,
          productType: t,
          spec: spec ? buildSpecLabel(t, spec) : "—",
          taxPrice: taxPrice && taxPrice > 0 ? taxPrice : null,
          netPrice,
          factory: baseRecord?.factory || null,
          updatedAt: safeIsoDate(baseRecord?.specGeneratedAt || baseRecord?.updatedAt),
          href: hrefMap.get(t) || `/products?type=${encodeURIComponent(t)}`,

          // ✅ Method A fields
          width,
          thickness,
          material,
        });
      }
    }

    return NextResponse.json({ ok: true, items });
  } catch (err) {
    console.error("❌ /api/home/snapshots error:", err);
    return NextResponse.json({ ok: false, items: [] }, { status: 500 });
  }
}
