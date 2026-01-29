// src/app/api/home/summary/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { BASE_PRICE_PRODUCTS } from "@/lib/productCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isLoggedInByCookie(cookie: string) {
  if (!cookie) return false;
  const keys = [
    "token=",
    "session=",
    "auth=",
    "admin_token=",
    "gxt_token=",
    "next-auth.session-token=",
    "__Secure-next-auth.session-token=",
  ];
  return keys.some((k) => cookie.includes(k));
}

function fmtNum(v: any) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  return String(n)
    .replace(/\.0+$/, "")
    .replace(/(\.\d*[1-9])0+$/, "$1");
}
function toNumOrNull(v: any): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function buildSpecLabel(productType: string, spec: any) {
  if (!spec || typeof spec !== "object") return "—";
  const t = spec.thickness || spec.t;
  const w = spec.width || spec.w;
  const h = spec.height || spec.h;
  const b = spec.wing || spec.b;
  const material = spec.material;
  const zinc = spec.zinc;
  const color = spec.color;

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

function safeIsoDate(x: any): string | null {
  if (!x) return null;
  try {
    const d = x instanceof Date ? x : new Date(x);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString();
  } catch {
    return null;
  }
}

function parseSpecJson(raw: any): any[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw as any[];
  if (typeof raw === "string") {
    try {
      const j = JSON.parse(raw);
      return Array.isArray(j) ? (j as any[]) : [];
    } catch {
      return [];
    }
  }
  if (Array.isArray((raw as any)?.rows)) return (raw as any).rows;
  if (Array.isArray((raw as any)?.data)) return (raw as any).data;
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
    const cookie = req.headers.get("cookie") || "";
    const loggedIn = isLoggedInByCookie(cookie);

    const types = BASE_PRICE_PRODUCTS.map((p) => p.code);

    const baseRows = await prisma.productbaseprice.findMany({
      where: { productType: { in: types } },
      orderBy: [{ updatedAt: "desc" }],
      select: {
        productType: true,
        factory: true,
        updatedAt: true,
        specGeneratedAt: true,
        specJson: true,
      },
      take: types.length * 8,
    });

    const latestByType = new Map<string, unknown>();
    for (const r of baseRows) {
      const t = String(r.productType || "");
      if (!t) continue;
      if (!latestByType.has(t)) latestByType.set(t, r);
    }

    const hrefMap = await getHrefByProductType(types);

    const priceRows: any[] = [];
    const perTypeLimit = 10;

    for (const t of types) {
      const base = latestByType.get(t);
      if (!base) continue;

      const specJson = parseSpecJson((base as any).specJson);
      const list = specJson.length ? specJson.slice(0, perTypeLimit) : [null];

      for (const spec of list) {
        const taxPrice =
          spec && (spec as any).costTaxIncluded != null ? Number(spec.costTaxIncluded) : null;
        const netPriceRaw = spec && (spec as any).costNet != null ? Number(spec.costNet) : null;

        const width = spec ? toNumOrNull((spec as any).width || (spec as any).w) : null;
        const thickness = spec ? toNumOrNull((spec as any).thickness || (spec as any).t) : null;
        const material = (spec as any).material != null ? String(spec.material) : null;

        priceRows.push({
          productId: 0,
          productName: BASE_PRICE_PRODUCTS.find((p) => p.code === t)?.label || t,
          productType: t,
          spec: spec ? buildSpecLabel(t, spec) : "—",
          taxPrice: taxPrice && taxPrice > 0 ? taxPrice : null,
          netPrice: loggedIn && netPriceRaw && netPriceRaw > 0 ? netPriceRaw : null,
          factory: (base as any).factory || null,
          updatedAt: safeIsoDate((base as any).specGeneratedAt || (base as any).updatedAt),
          href: hrefMap.get(t) || `/products?type=${encodeURIComponent(t)}`,

          // ✅ Method A fields
          width,
          thickness,
          material,
        });
      }
    }

    const carouselProducts = await prisma.product.findMany({
      orderBy: [{ updatedAt: "desc" }],
      take: 24,
      select: { id: true, name: true, main_image: true, slug: true, productType: true },
    });

    const carousel = carouselProducts.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      productType: p.productType || null,
      main_image: p.main_image,
      href: p.slug && p.slug.trim() ? `/products/${p.slug}` : `/products/p-${p.id}`,
    }));

    return NextResponse.json({ ok: true, priceRows, carouselProducts: carousel });
  } catch (e: any) {
    console.error("❌ /api/home/summary error:", e);
    return NextResponse.json(
      { ok: false, error: (e as any).message || "home summary api error" },
      { status: 500 }
    );
  }
}
