// src/app/api/public/spec-options/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const prisma = new PrismaClient();

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

function toStr(v: unknown) {
  return (v || "").toString().trim();
}
function normSpecSep(s: unknown) {
  return String(s || "")
    .trim()
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "");
}
function toNumStr(v: unknown): string | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? String(n) : null;
}

// 从 “355*2.5Q195” 或 “355*2.5” 拆出宽厚（只做兜底用）
function splitWidthThickness(specRaw: string) {
  const s = normSpecSep(specRaw);
  if (!s) return { widthKey: null as string | null, thickness: null as string | null };
  const parts = s.split("*").filter(Boolean);
  if (parts.length < 2) return { widthKey: s, thickness: null };

  const a = parts[0];
  const b = parts[1];

  const na = Number(a);
  const nb = Number(b);

  // 行业常识：厚<=30；宽>30
  if (Number.isFinite(na) && Number.isFinite(nb)) {
    if (na <= 30 && nb > 30) return { widthKey: String(nb), thickness: String(na) }; // 厚*宽
    if (nb <= 30 && na > 30) return { widthKey: String(na), thickness: String(nb) }; // 宽*厚
  }

  // 兜底：按宽*厚
  return { widthKey: a || null, thickness: b || null };
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const bodyRecord = asRecord(body) || {};
    const productType = toStr(bodyRecord.productType);
    if (!productType) {
      return NextResponse.json({ ok: false, error: "productType required" }, { status: 400 });
    }

    const rows: unknown[] = await prisma.productbaseprice.findMany({
      where: { productType },
      orderBy: { updatedAt: "desc" },
      take: 500,
      select: {
        id: true,
        productType: true,
        updatedAt: true,
        specJson: true,
      },
    });

    // widthKey -> Set(thickness)
    const map = new Map<string, Set<string>>();
    const materialSet = new Set<string>();

    for (const r of rows) {
      const rowRecord = asRecord(r) || {};
      const sj = rowRecord.specJson as unknown;

      const candidates: unknown[] = [];
      if (Array.isArray(sj)) candidates.push(...sj);
      else if (sj && typeof sj === "object") candidates.push(sj);

      for (const c of candidates) {
        const cRecord = asRecord(c) || {};
        // ✅ 优先用你矩阵里稳定字段：width/thickness/material
        const widthKeyDirect =
          toNumStr(cRecord.width || cRecord.stripWidth || null) || toStr(cRecord.spec || "");
        const thicknessDirect = toNumStr(cRecord.thickness || null);

        let widthKey: string | null = null;
        let thickness: string | null = null;

        if (widthKeyDirect && thicknessDirect) {
          widthKey = normSpecSep(widthKeyDirect); // 带钢：这里就是 "355"
          thickness = thicknessDirect;
        } else {
          // ✅ 兜底：如果有人把 specFull 写成 "355*2.5"
          const specFull = toStr(cRecord.specFull || "");
          const specRaw = toStr(
            cRecord.spec || cRecord.specification || cRecord.model || ""
          );
          const candidate = specFull || specRaw;
          if (candidate && candidate.includes("*")) {
            const sp = splitWidthThickness(candidate);
            widthKey = sp.widthKey;
            thickness = sp.thickness;
          }
        }

        if (!widthKey || !thickness) continue;

        if (!map.has(widthKey)) map.set(widthKey, new Set());
        map.get(widthKey)!.add(thickness);

        const mat = toStr(cRecord.material || "");
        if (mat) materialSet.add(mat);
      }
    }

    const widthKeys = Array.from(map.keys()).sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
    const widthToThickness: Record<string, string[]> = {};
    for (const k of widthKeys) {
      widthToThickness[k] = Array.from(map.get(k) || []).sort((a, b) => Number(a) - Number(b));
    }

    const materials = Array.from(materialSet).filter(Boolean);

    return NextResponse.json({
      ok: true,
      data: {
        widthKeys,
        widthToThickness,
        materials: materials.length ? materials : ["Q195", "Q235", "Q355"],
      },
    });
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "server error" },
      { status: 500 }
    );
  }
}
