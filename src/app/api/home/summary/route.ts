// src/app/api/home/summary/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { BASE_PRICE_PRODUCTS } from "@/lib/productCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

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

    const priceRows: LooseRecord[] = [];
    const perTypeLimit = 10;

    for (const t of types) {
      const base = latestByType.get(t);
      if (!base) continue;

      const baseRecord = asRecord(base);
      const specJson = parseSpecJson(baseRecord?.specJson);
      const list = specJson.length ? specJson.slice(0, perTypeLimit) : [null];

      for (const spec of list) {
        const specRecord = asRecord(spec);
        const taxPrice =
          specRecord?.costTaxIncluded != null ? Number(specRecord.costTaxIncluded) : null;
        const netPriceRaw = specRecord?.costNet != null ? Number(specRecord.costNet) : null;

        const width = specRecord ? toNumOrNull(specRecord.width || specRecord.w) : null;
        const thickness = specRecord ? toNumOrNull(specRecord.thickness || specRecord.t) : null;
        const material = specRecord?.material != null ? String(specRecord.material) : null;

        priceRows.push({
          productId: 0,
          productName: BASE_PRICE_PRODUCTS.find((p) => p.code === t)?.label || t,
          productType: t,
          spec: spec ? buildSpecLabel(t, spec) : "—",
          taxPrice: taxPrice && taxPrice > 0 ? taxPrice : null,
          netPrice: loggedIn && netPriceRaw && netPriceRaw > 0 ? netPriceRaw : null,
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
  } catch (e: unknown) {
    console.error("❌ /api/home/summary error:", e);
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "home summary api error" },
      { status: 500 }
    );
  }
}
