// src/app/api/public/quote-options/route.ts
import { NextResponse } from "next/server";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

type FieldKey = "width" | "thickness" | "material" | "model";
type SpecThicknessPair = { spec: string; thickness: string };
type SpecMaterialPair = { spec: string; material: string };

function clip(s: string | null, max = 80) {
  if (!s) return "";
  const t = String(s).trim();
  return t.length > max ? t.slice(0, max) : t;
}
function normStr(v: unknown) {
  if (v === null || v === undefined) return "";
  return String(v).trim();
}
function toNum(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function uniqNonEmpty(arr: unknown[]) {
  const out: unknown[] = [];
  const set = new Set<string>();
  for (const v of arr || []) {
    if (v === null || v === undefined) continue;
    const s = typeof v === "string" ? v.trim() : String(v);
    if (!s) continue;
    if (set.has(s)) continue;
    set.add(s);
    out.push(v);
  }
  return out;
}
function pushField(fields: unknown[], key: FieldKey, label: string, options: unknown[]) {
  const uniq = uniqNonEmpty(options);
  if (uniq.length === 0) return;
  fields.push({ key, label, options: uniq });
}
function sortNumbersSafe(arr: unknown[]) {
  const nums = arr.map((x) => Number(x)).filter((n) => Number.isFinite(n));
  nums.sort((a, b) => a - b);
  return nums;
}
function sortStringsSafe(arr: unknown[]) {
  const strs = arr
    .map((x) => (x === null || x === undefined ? "" : String(x).trim()))
    .filter((s) => s);
  strs.sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
  return Array.from(new Set(strs));
}

function canonicalOptionValue(v: unknown) {
  if (v === null || v === undefined) return "";
  const s = String(v).trim();
  if (!s) return "";
  const n = Number(s);
  if (Number.isFinite(n)) return String(n);
  return s;
}

function hasPricedValue(row: Record<string, unknown>) {
  const picks = [
    row.priceTax,
    row.taxPrice,
    row.price,
    row.finalTaxPrice,
    row.final_price,
    row.offerPrice,
  ];
  return picks.some((x) => {
    const n = Number(x);
    return Number.isFinite(n) && n > 0;
  });
}

function buildSpecThicknessPairs(rows: unknown[], specKey: "spec" | "width"): SpecThicknessPair[] {
  const out: SpecThicknessPair[] = [];
  const seen = new Set<string>();

  for (const r of rows || []) {
    const rr = r && typeof r === "object" ? (r as Record<string, unknown>) : {};
    if (!hasPricedValue(rr)) continue;

    const rawSpec = specKey === "width" ? (rr.width ?? rr.stripWidth) : rr.spec;
    const rawThk = rr.thickness;

    const spec = canonicalOptionValue(rawSpec);
    const thickness = canonicalOptionValue(rawThk);
    if (!spec || !thickness) continue;

    const k = `${spec}__${thickness}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ spec, thickness });
  }

  return out;
}

function buildSpecMaterialPairs(rows: unknown[], specKey: "spec" | "width"): SpecMaterialPair[] {
  const out: SpecMaterialPair[] = [];
  const seen = new Set<string>();

  for (const r of rows || []) {
    const rr = r && typeof r === "object" ? (r as Record<string, unknown>) : {};
    if (!hasPricedValue(rr)) continue;

    const rawSpec = specKey === "width" ? (rr.width ?? rr.stripWidth) : rr.spec;
    const spec = canonicalOptionValue(rawSpec);
    const material = normStr(rr.material);
    if (!spec || !material) continue;

    const k = `${spec}__${material}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ spec, material });
  }

  return out;
}

function isStripCategory(category: string, code: string) {
  if (category === "管材") return false;
  return (
    category === "带钢" ||
    category === "板卷" ||
    (code.startsWith("strip_") && !code.includes("pipe")) ||
    code.startsWith("coil_")
  );
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const code = clip(searchParams.get("code"));
    if (!code) {
      return NextResponse.json(
        { ok: false, message: "缺少参数 code" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const item = PRODUCT_CATALOG.find((p) => p.code === code);
    const fields: unknown[] = [];

    // ✅ 注意：下拉选项不应该因为价格无效而空，所以 dropInvalidPrice=false
    const rows = await readUnifiedSnapshotRows(code, {
      takeRaw: 80,
      takeFinal: 12000,
      dropInvalidPrice: false,
    });

    if (!rows.length) {
      return NextResponse.json(
        { ok: true, code, label: item?.label || code, fields: [] },
        { headers: NO_STORE_HEADERS }
      );
    }

    const category = item?.category || "";

    // A) 带钢/板卷：直接取 row.width/row.thickness；material 取 row.material
    // ✅ 你现在 spec=宽度（展示），不能再 parseSpecWT(spec)
    if (isStripCategory(category, code)) {
      const widths: number[] = [];
      const thicks: number[] = [];
      const mats: string[] = [];

      for (const r of rows as unknown[]) {
        // ✅ width/thickness 优先读字段（你矩阵/统一快照已经稳定输出）
        const rr = r && typeof r === "object" ? (r as Record<string, unknown>) : {};
        const w = toNum(rr.width || rr.stripWidth || null);
        const t = toNum(rr.thickness || null);

        if (w != null && w > 0) widths.push(w);
        if (t != null && t > 0) thicks.push(t);

        const m = normStr(rr.material);
        if (m) mats.push(m);
      }

      pushField(fields, "width", "宽度", sortNumbersSafe(widths));
      pushField(fields, "thickness", "厚度", sortNumbersSafe(thicks));
      pushField(fields, "material", "材质", sortStringsSafe(mats));
      const specThicknessPairs = buildSpecThicknessPairs(rows as unknown[], "width");
      const specMaterialPairs = buildSpecMaterialPairs(rows as unknown[], "width");

      return NextResponse.json(
        {
          ok: true,
          code,
          label: item?.label || code,
          fields,
          specThicknessPairs,
          specMaterialPairs,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // B) 管材：model=spec；thickness 取 row.thickness
    if (category === "管材") {
      const models = (rows as unknown[]).map((r) =>
        r && typeof r === "object" ? (r as Record<string, unknown>).spec : null
      );
      const thicks = (rows as unknown[])
        .map((r) => (r && typeof r === "object" ? (r as Record<string, unknown>).thickness : null))
        .map((x) => toNum(x))
        .filter((x): x is number => x != null);

      pushField(fields, "model", "规格", sortStringsSafe(models));
      pushField(fields, "thickness", "厚度", sortNumbersSafe(thicks));
      const specThicknessPairs = buildSpecThicknessPairs(rows as unknown[], "spec");
      const specMaterialPairs = buildSpecMaterialPairs(rows as unknown[], "spec");

      return NextResponse.json(
        {
          ok: true,
          code,
          label: item?.label || code,
          fields,
          specThicknessPairs,
          specMaterialPairs,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // C) 型钢：model=spec（C/Z 如果你要厚度下拉，也可以在这里加 thickness）
    if (category === "型钢") {
      const models = (rows as unknown[]).map((r) =>
        r && typeof r === "object" ? (r as Record<string, unknown>).spec : null
      );
      const thicks = (rows as unknown[])
        .map((r) => (r && typeof r === "object" ? (r as Record<string, unknown>).thickness : null))
        .map((x) => toNum(x))
        .filter((x): x is number => x != null);
      const mats = (rows as unknown[])
        .map((r) => (r && typeof r === "object" ? (r as Record<string, unknown>).material : null))
        .map((x) => normStr(x))
        .filter(Boolean);

      pushField(fields, "model", "型号", sortStringsSafe(models));
      pushField(fields, "thickness", "厚度", sortNumbersSafe(thicks));
      pushField(fields, "material", "材质", sortStringsSafe(mats));
      const specThicknessPairs = buildSpecThicknessPairs(rows as unknown[], "spec");
      const specMaterialPairs = buildSpecMaterialPairs(rows as unknown[], "spec");
      return NextResponse.json(
        {
          ok: true,
          code,
          label: item?.label || code,
          fields,
          specThicknessPairs,
          specMaterialPairs,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { ok: true, code, label: item?.label || code, fields: [] },
      { headers: NO_STORE_HEADERS }
    );
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, message: e instanceof Error ? e.message : "Server error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
