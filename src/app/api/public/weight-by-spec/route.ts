import { NextRequest, NextResponse } from "next/server";
import { getParseStrategy, resolveProductCode } from "@/lib/productCatalog";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normStr(v: unknown) {
  return String(v ?? "").trim();
}

function normSpec(v: unknown) {
  return normStr(v)
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "");
}

function toNum(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function sameNum(a: number | null, b: number | null, eps = 1e-3) {
  if (a == null || b == null) return false;
  return Math.abs(a - b) <= eps;
}

function splitTailThickness(spec: string): { spec: string; thickness: number | null } {
  const s = normSpec(spec);
  const parts = s.split("*").filter(Boolean);
  if (parts.length < 2) return { spec: s, thickness: null };
  const last = toNum(parts[parts.length - 1]);
  if (last == null || !(last > 0 && last <= 30)) return { spec: s, thickness: null };
  return { spec: parts.slice(0, -1).join("*"), thickness: last };
}

function parseThicknessLooseFromSpec(specRaw: string): number | null {
  const s = normSpec(specRaw);
  if (!s) return null;
  const parts = s.split("*").filter(Boolean);
  if (parts.length < 2) return null;
  const tail = parts[parts.length - 1] || "";
  const m = tail.match(/[0-9]+(?:\.[0-9]+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) && n > 0 && n <= 30 ? n : null;
}

function parsePipeSide(specRaw: string): number | null {
  const s = normStr(specRaw);
  if (!s) return null;
  const head = s.split("*").filter(Boolean)[0] || s;
  const roundMap: Record<string, number> = {
    "4分": 21.3,
    "6分": 26.9,
    "1寸": 33.7,
    "1.2寸": 42.4,
    "1寸2": 42.4,
    "1.5寸": 48.3,
    "1寸半": 48.3,
    "2寸": 60.3,
    "2.5寸": 76.1,
    "3寸": 88.9,
    "4寸": 114.3,
    "5寸": 140,
    "6寸": 165,
    "8寸": 219,
  };
  if (roundMap[head]) return roundMap[head];
  return toNum(head);
}

function isPipeProductType(productType: string): boolean {
  const pt = normStr(productType);
  if (!pt) return false;
  return (
    pt === "pipe_gi" ||
    pt === "pipe_black" ||
    pt === "spiral_weld_pipe" ||
    pt === "square_pipe" ||
    pt === "rect_pipe" ||
    pt === "galvanized_square_pipe" ||
    pt.startsWith("pipe_")
  );
}

function parsePipeSideCandidates(specRaw: string): number[] {
  const s = normStr(specRaw);
  if (!s) return [];
  const head = s.split("*").filter(Boolean)[0] || s;
  const mapped = parsePipeSide(s);
  const numericHead = toNum(head);
  const numericHeadLoose = (() => {
    const m = head.match(/[0-9]+(?:\.[0-9]+)?/);
    if (!m) return null;
    const n = Number(m[0]);
    return Number.isFinite(n) ? n : null;
  })();
  const out = [mapped, numericHead, numericHeadLoose].filter(
    (v): v is number => v != null && Number.isFinite(v)
  );
  return Array.from(new Set(out));
}

async function findPipeWeightFromMatrix(params: {
  productType: string;
  productTypeRaw: string;
  spec: string;
  thickness: number | null;
}) {
  const { productType, productTypeRaw, spec, thickness } = params;
  if (thickness == null) return null;
  const sideCandidates = parsePipeSideCandidates(spec);
  if (!sideCandidates.length) return null;

  const candidateTypes = Array.from(new Set([productType, productTypeRaw]));
  const rows = await prisma.pipeWeightMatrix.findMany({
    where: {
      productType: { in: candidateTypes },
      thickness: { gte: thickness - 0.001, lte: thickness + 0.001 },
      OR: sideCandidates.map((side) => ({
        side: { gte: side - 0.001, lte: side + 0.001 },
      })),
    },
    orderBy: { updatedAt: "desc" },
    take: 1,
    select: { side: true, thickness: true, weightPerMeter: true },
  });
  const hit = rows[0];
  if (!hit || !Number.isFinite(Number(hit.weightPerMeter))) return null;
  return {
    spec: normSpec(spec),
    thickness: Number(hit.thickness),
    weightPerMeter: Number(hit.weightPerMeter),
  };
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const productTypeRaw = normStr(url.searchParams.get("productType"));
    const specRaw = normStr(url.searchParams.get("spec"));
    const thkRaw = normStr(url.searchParams.get("thickness"));

    if (!productTypeRaw || !specRaw) {
      return NextResponse.json({ ok: false, error: "缺少 productType/spec" }, { status: 400 });
    }

    const productType = resolveProductCode(productTypeRaw) || productTypeRaw;
    const strategy = getParseStrategy(productType);
    const split = splitTailThickness(specRaw);
    const qSpec = normSpec(split.spec || specRaw);
    const qThk = toNum(thkRaw) ?? split.thickness ?? parseThicknessLooseFromSpec(specRaw);

    // 管类优先直接查支重矩阵，避免被快照解析异常阻断
    if (isPipeProductType(productType)) {
      const direct = await findPipeWeightFromMatrix({
        productType,
        productTypeRaw,
        spec: qSpec || specRaw,
        thickness: qThk,
      });
      if (direct) {
        return NextResponse.json({
          ok: true,
          data: {
            productType,
            spec: direct.spec,
            thickness: direct.thickness,
            weightPerMeter: direct.weightPerMeter,
            weightPerPiece: null,
            sourceTable: "pipe_weight_matrix",
          },
        });
      }
    }

    let rows: Awaited<ReturnType<typeof readUnifiedSnapshotRows>> = [];
    try {
      rows = await readUnifiedSnapshotRows(productType, {
        takeRaw: 80,
        takeFinal: 20000,
        dropInvalidPrice: false,
        includeWarehouseVariants: true,
        includeSourceVariants: true,
      });
    } catch {
      rows = [];
    }

    const scored = (rows || [])
      .map((r) => {
        const rSpec = normSpec(r.spec);
        const rThk = toNum(r.thickness);
        const rawWpm = toNum(r.weightPerMeter) ?? toNum((r as Record<string, unknown>).weight);
        const rawWpp = toNum(r.weightPerPiece);
        const wpm = rawWpm != null && rawWpm > 0 ? rawWpm : null;
        const wpp = rawWpp != null && rawWpp > 0 ? rawWpp : null;
        const tax = toNum(r.priceTax) ?? Number.POSITIVE_INFINITY;

        if (wpm == null && wpp == null) return null;

        let specHit = false;
        if (strategy === "WT") {
          const qHead = qSpec.split("*").filter(Boolean)[0] || qSpec;
          const rHead = rSpec.split("*").filter(Boolean)[0] || rSpec;
          specHit = !!qHead && qHead === rHead;
        } else if (strategy === "MODEL_THICKNESS") {
          specHit = rSpec === qSpec || rSpec.startsWith(`${qSpec}*`);
        } else {
          specHit = rSpec === qSpec || rSpec.startsWith(`${qSpec}*`);
        }
        if (!specHit) return null;

        const thkHit = qThk == null || sameNum(rThk, qThk);
        const score = (thkHit ? 0 : 1) * 10_000 + tax;

        return { r, wpm, wpp, score };
      })
      .filter(Boolean) as Array<{
      r: (typeof rows)[number];
      wpm: number | null;
      wpp: number | null;
      score: number;
    }>;

    if (!scored.length) {
      // 管类兜底：读 pipe_weight_matrix（你后台录入的支重矩阵）
      if (isPipeProductType(productType) && qThk != null) {
        const fallback = await findPipeWeightFromMatrix({
          productType,
          productTypeRaw,
          spec: qSpec || specRaw,
          thickness: qThk,
        });
        if (fallback) {
          return NextResponse.json({
            ok: true,
            data: {
              productType,
              spec: fallback.spec,
              thickness: fallback.thickness,
              weightPerMeter: fallback.weightPerMeter,
              weightPerPiece: null,
              sourceTable: "pipe_weight_matrix",
            },
          });
        }
      }
      return NextResponse.json({ ok: false, error: "未命中理论重量" }, { status: 200 });
    }

    scored.sort((a, b) => a.score - b.score);
    const best = scored[0];

    return NextResponse.json({
      ok: true,
      data: {
        productType,
        spec: normStr(best.r.spec),
        thickness: best.r.thickness != null ? Number(best.r.thickness) : null,
        weightPerMeter: best.wpm,
        weightPerPiece: best.wpp,
        sourceTable: best.r.sourceTable || null,
      },
    });
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "系统繁忙" },
      { status: 500 }
    );
  }
}
