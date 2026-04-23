import { NextRequest, NextResponse } from "next/server";
import {
  BASE_PRICE_PRODUCTS,
  getParseStrategy,
  getProductCategory,
  resolveProductCode,
} from "@/lib/productCatalog";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";
import { prisma } from "@/lib/prisma";
import {
  buildSteelHashRangeCandidates,
  parseSteelHashRangeSpec,
  getSteelHashRangeWeight,
} from "@/lib/specParser";
import { resolveSteelWeight } from "@/lib/steelWeight";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normStr(v: unknown) {
  return String(v ?? "").trim();
}

function normSpec(v: unknown) {
  return normStr(v).replace(/[×xX]/g, "*").replace(/\s+/g, "");
}

function toNum(v: unknown): number | null {
  if (typeof v === "string" && v.trim() === "") return null;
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
    pt === "strip_galvanized_round_pipe" ||
    pt === "zam_round_pipe" ||
    pt === "spiral_weld_pipe" ||
    pt === "square_rect_pipe" ||
    pt === "galvanized_square_rect_pipe" ||
    pt === "strip_galvanized_square_rect_pipe" ||
    pt === "zam_square_rect_pipe" ||
    pt.startsWith("pipe_")
  );
}

function isSteelProfileProductType(productType: string): boolean {
  const pt = normStr(productType);
  if (!pt) return false;
  const cat = getProductCategory(pt);
  // C/Z 型钢属于基础价格类，不能走钢型材价格表
  if (pt === "c_steel" || pt === "z_steel") return false;
  if (pt === "round_steel" || pt === "round_gi_steel") return false;
  return cat === "型钢";
}

function isBasePriceProductType(productType: string): boolean {
  const pt = normStr(productType);
  if (!pt) return false;
  const cat = getProductCategory(pt);
  if (cat === "带钢" || cat === "板卷") return true;
  return (BASE_PRICE_PRODUCTS || []).some((p) => String(p.code || "").trim() === pt);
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

function parsePipeSidePair(specRaw: string): { side: number | null; side2: number | null } {
  const s = normSpec(specRaw);
  if (!s) return { side: null, side2: null };

  const segs = s.split("*").filter(Boolean);
  const side = parsePipeSide(s);
  if (segs.length < 2) return { side, side2: null };

  const n1 = toNum(segs[0]);
  const n2 = toNum(segs[1]);
  if (n1 == null || n2 == null) return { side, side2: null };
  if (Math.abs(n1 - n2) <= 1e-6) return { side: n1, side2: null };
  return { side: n1, side2: n2 };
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
  const pair = parsePipeSidePair(spec);
  const isRect = pair.side != null && pair.side2 != null;

  const candidateTypes = Array.from(new Set([productType, productTypeRaw]));
  const where: Record<string, unknown> = {
    productType: { in: candidateTypes },
    thickness: { gte: thickness - 0.001, lte: thickness + 0.001 },
  };

  if (isRect) {
    if (pair.side == null || pair.side2 == null) return null;
    where["OR"] = [
      {
        AND: [
          { side: { gte: pair.side - 0.001, lte: pair.side + 0.001 } },
          { side2: { gte: pair.side2 - 0.001, lte: pair.side2 + 0.001 } },
        ],
      },
      {
        AND: [
          { side: { gte: pair.side2 - 0.001, lte: pair.side2 + 0.001 } },
          { side2: { gte: pair.side - 0.001, lte: pair.side + 0.001 } },
        ],
      },
    ];
  } else {
    where["OR"] = sideCandidates.map((side) => ({
      side: { gte: side - 0.001, lte: side + 0.001 },
    }));
  }

  const findArgs = {
    where,
    orderBy: { updatedAt: "desc" },
    take: 1,
    select: { side: true, side2: true, thickness: true, weightPerMeter: true },
  } as unknown as Parameters<typeof prisma.pipeWeightMatrix.findMany>[0];
  const rows = await prisma.pipeWeightMatrix.findMany(findArgs);
  const hit = rows[0];
  if (hit && Number.isFinite(Number(hit.weightPerMeter))) {
    return {
      spec: normSpec(spec),
      thickness: Number(hit.thickness),
      weightPerMeter: Number(hit.weightPerMeter),
    };
  }

  // 管类保护：已知厚度时必须精确命中，避免“最近厚度”导致错误支重
  if (thickness != null) return null;

  // 仅在厚度未知时，才允许同口径(矩管含 side2)近似兜底
  const nearWhere: Record<string, unknown> = { productType: { in: candidateTypes } };
  if (isRect) {
    if (pair.side == null || pair.side2 == null) return null;
    nearWhere["OR"] = [
      {
        AND: [
          { side: { gte: pair.side - 0.001, lte: pair.side + 0.001 } },
          { side2: { gte: pair.side2 - 0.001, lte: pair.side2 + 0.001 } },
        ],
      },
      {
        AND: [
          { side: { gte: pair.side2 - 0.001, lte: pair.side2 + 0.001 } },
          { side2: { gte: pair.side - 0.001, lte: pair.side + 0.001 } },
        ],
      },
    ];
  } else {
    nearWhere["OR"] = sideCandidates.map((side) => ({
      side: { gte: side - 0.001, lte: side + 0.001 },
    }));
  }

  const nearArgs = {
    where: nearWhere,
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: { side: true, side2: true, thickness: true, weightPerMeter: true },
  } as unknown as Parameters<typeof prisma.pipeWeightMatrix.findMany>[0];
  const nearRows = await prisma.pipeWeightMatrix.findMany(nearArgs);
  if (!nearRows.length) return null;
  const best = nearRows
    .filter(
      (r) => Number.isFinite(Number(r.weightPerMeter)) && Number.isFinite(Number(r.thickness))
    )
    .sort(
      (a, b) =>
        Math.abs(Number(a.thickness) - thickness) - Math.abs(Number(b.thickness) - thickness)
    )[0];
  if (!best) return null;
  return {
    spec: normSpec(spec),
    thickness: Number(best.thickness),
    weightPerMeter: Number(best.weightPerMeter),
  };
}

function getPipeLookupDebug(params: {
  productType: string;
  productTypeRaw: string;
  spec: string;
  thickness: number | null;
}) {
  const { productType, productTypeRaw, spec, thickness } = params;
  const sideCandidates = parsePipeSideCandidates(spec);
  const pair = parsePipeSidePair(spec);
  const candidateTypes = Array.from(new Set([productType, productTypeRaw]));
  return {
    candidateTypes,
    qSpec: spec,
    qThk: thickness,
    sideCandidates,
    sidePair: pair,
  };
}

function normProfileSpec(v: unknown) {
  const raw = normStr(v)
    .replace(/[×xX]/g, "*")
    .replace(/[－—–~～]/g, "-")
    .replace(/\s+/g, "")
    .toLowerCase();
  if (!raw.includes("#")) return raw;
  return parseSteelHashRangeSpec(raw).normalizedCompact.toLowerCase() || raw;
}

function getSteelProfileTypeCandidates(productType: string, productTypeRaw: string): string[] {
  const out = new Set<string>();
  const push = (value: string) => {
    const v = normStr(value);
    if (v) out.add(v);
  };

  push(productType);
  push(productTypeRaw);

  const normalized = normStr(productType);
  const rawNormalized = normStr(productTypeRaw);
  const both = [normalized, rawNormalized];

  for (const code of both) {
    if (code === "h_beam") push("h_steel");
    if (code === "h_steel") push("h_beam");
    if (code === "i_steel") push("i_beam");
    if (code === "i_beam") push("i_steel");
    if (code === "i_beam_gi") {
      push("i_beam");
      push("i_steel");
      push("i_gi_steel");
    }
    if (code === "channel_steel") push("u_steel");
    if (code === "u_steel") push("channel_steel");
    if (code === "channel_gi_steel") push("u_steel_gi");
    if (code === "u_steel_gi") push("channel_gi_steel");
  }

  return Array.from(out);
}

function getSteelProfileSpecCandidates(specRaw: string): string[] {
  const spec = normStr(specRaw);
  if (!spec) return [];

  if (spec.includes("#")) {
    return buildSteelHashRangeCandidates(spec);
  }

  const out = new Set<string>();
  const push = (value: string) => {
    const v = normStr(value);
    if (v) out.add(v);
  };

  push(spec);
  const addStar = spec.match(/^([0-9]+(?:\.[0-9]+)?#)([^*].+)$/);
  if (addStar) push(`${addStar[1]}*${addStar[2]}`);
  push(spec.replace(/#\*/g, "#"));

  return Array.from(out);
}

function splitProfileTailThickness(specRaw: string): { model: string; thickness: number | null } {
  const s = normProfileSpec(specRaw);
  if (!s) return { model: "", thickness: null };
  if (s.includes("#")) {
    const parsed = parseSteelHashRangeSpec(s);
    return {
      model: parsed.model || s,
      thickness: getSteelHashRangeWeight(s),
    };
  }
  const segs = s.split("*").filter(Boolean);
  if (segs.length < 2) return { model: s, thickness: null };
  const tail = toNum(segs[segs.length - 1]);
  if (tail != null && tail > 0 && tail <= 30) {
    return { model: segs.slice(0, -1).join("*"), thickness: tail };
  }
  return { model: s, thickness: null };
}

async function findSteelProfileWeight(params: {
  productType: string;
  productTypeRaw: string;
  spec: string;
  thickness: number | null;
}) {
  const { productType, productTypeRaw, spec, thickness } = params;
  const candidateTypes = getSteelProfileTypeCandidates(productType, productTypeRaw);
  const specCandidates = getSteelProfileSpecCandidates(spec);
  const qVariants = specCandidates.map((candidate) => {
    const qNorm = normProfileSpec(candidate);
    const qSplit = splitProfileTailThickness(candidate);
    return {
      qNorm,
      qModel: qSplit.model || qNorm,
      qThk: thickness ?? qSplit.thickness,
    };
  });

  const rows = await prisma.steelProfilePrice.findMany({
    where: {
      profileType: { in: candidateTypes },
      weightPerMeter: { gt: 0 },
    },
    orderBy: { updatedAt: "desc" },
    take: 300,
    select: { spec: true, weightPerMeter: true, updatedAt: true },
  });

  const scored = rows
    .map((r) => {
      const rs = normProfileSpec(r.spec);
      if (!rs) return null;
      const rSplit = splitProfileTailThickness(rs);
      const rModel = rSplit.model || rs;
      const rThk = rSplit.thickness;
      let bestScore: number | null = null;

      for (const q of qVariants) {
        const exact = rs === q.qNorm;
        const modelExact = !!q.qModel && rModel === q.qModel;
        const modelPrefix =
          !!q.qModel && (rModel.startsWith(q.qModel) || q.qModel.startsWith(rModel));
        if (!exact && !modelExact && !modelPrefix) continue;

        const thkPenalty =
          q.qThk == null || rThk == null
            ? 1
            : sameNum(rThk, q.qThk, 1e-3)
              ? 0
              : Math.abs(rThk - q.qThk);
        const specPenalty = exact ? 0 : modelExact ? 10 : 20;
        const score = specPenalty * 10_000 + thkPenalty * 100;
        if (bestScore == null || score < bestScore) bestScore = score;
      }

      if (bestScore == null) return null;
      return { r, score: bestScore };
    })
    .filter(Boolean) as Array<{ r: { spec: string; weightPerMeter: number }; score: number }>;

  if (!scored.length) return null;
  scored.sort((a, b) => a.score - b.score);
  const best = scored[0].r;
  const weightPerMeter = Number(best.weightPerMeter);
  return {
    spec: normStr(best.spec),
    weightPerMeter,
    // 型钢表当前只维护单一重量字段，前端按该口径直接展示；
    // 这里不能擅自乘 6 生成支重，否则详情页会把米重放大成 6 米重量。
    weightPerPiece: null,
    sourceTable: "steel_profile_price",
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
    const basePriceType = isBasePriceProductType(productType);

    // 🔒 硬保护：基础价格类只能走基础价格快照链路，禁止落到管类/型钢支重表
    if (process.env.NODE_ENV !== "production" && basePriceType) {
      if (isPipeProductType(productType) || isSteelProfileProductType(productType)) {
        throw new Error(
          `基础价格类分流保护触发: productType=${productType} 禁止走 pipe_weight_matrix/steel_profile_price`
        );
      }
    }

    const split = splitTailThickness(specRaw);
    const qSpec = normSpec(split.spec || specRaw);
    const thkFromParam = toNum(thkRaw);
    const qThk =
      thkFromParam != null && thkFromParam > 0
        ? thkFromParam
        : (split.thickness ?? parseThicknessLooseFromSpec(specRaw));

    const unified = resolveSteelWeight({
      productType,
      spec: specRaw,
      dimensions: {
        thicknessMm: qThk,
      },
    });
    if (unified) {
      return NextResponse.json({
        ok: true,
        data: {
          productType,
          spec: qSpec || specRaw,
          thickness: qThk,
          weightPerMeter: unified.kgPerMeter ?? null,
          weightPerPiece: unified.kgPerPiece ?? null,
          defaultLengthMeter: unified.defaultLengthMeter ?? null,
          displayValue: unified.displayValue ?? null,
          displayUnit: unified.displayUnit ?? null,
          source: unified.source,
          note: unified.note ?? null,
          sourceTable: unified.source,
        },
      });
    }

    const isPipe = !basePriceType && isPipeProductType(productType);

    // ✅ 管类硬规则：仅从 pipe_weight_matrix 读取支重，不走快照兜底
    if (isPipe) {
      const debug = getPipeLookupDebug({
        productType,
        productTypeRaw,
        spec: qSpec || specRaw,
        thickness: qThk,
      });
      const direct = await findPipeWeightFromMatrix({
        productType,
        productTypeRaw,
        spec: qSpec || specRaw,
        thickness: qThk,
      });
      if (direct) {
        const directResolved = resolveSteelWeight({
          productType,
          spec: `${direct.spec}${direct.thickness != null ? `*${direct.thickness}` : ""}`,
        });
        return NextResponse.json({
          ok: true,
          data: {
            productType,
            spec: direct.spec,
            thickness: direct.thickness,
            weightPerMeter: direct.weightPerMeter,
            weightPerPiece: directResolved?.kgPerPiece ?? null,
            sourceTable: "pipe_weight_matrix",
          },
        });
      }

      const formulaWeight = resolveSteelWeight({
        productType,
        spec: specRaw,
        dimensions: { thicknessMm: qThk },
      });
      const formulaWeightPerMeter = formulaWeight?.kgPerMeter ?? null;
      if (formulaWeightPerMeter != null) {
        return NextResponse.json({
          ok: true,
          data: {
            productType,
            spec: qSpec || specRaw,
            thickness: qThk,
            weightPerMeter: Number(formulaWeightPerMeter.toFixed(3)),
            weightPerPiece: formulaWeight?.kgPerPiece ?? null,
            sourceTable: "formula_pipe",
          },
        });
      }

      return NextResponse.json(
        {
          ok: false,
          error: "未命中管类支重矩阵",
          data: {
            productType,
            spec: qSpec || specRaw,
            thickness: qThk,
            sourceTable: "pipe_weight_matrix",
            ...(process.env.NODE_ENV !== "production" ? { debug } : {}),
          },
        },
        { status: 200 }
      );
    }

    const isSteelProfile = !basePriceType && isSteelProfileProductType(productType);

    // ✅ 型钢类硬规则：仅从 steel_profile_price 读取支重，不走快照/计算推导
    if (isSteelProfile) {
      const directProfile = await findSteelProfileWeight({
        productType,
        productTypeRaw,
        spec: qSpec || specRaw,
        thickness: qThk,
      });
      if (directProfile) {
        return NextResponse.json({
          ok: true,
          data: {
            productType,
            spec: directProfile.spec,
            thickness: qThk,
            weightPerMeter: directProfile.weightPerMeter,
            weightPerPiece: directProfile.weightPerPiece,
            sourceTable: directProfile.sourceTable,
          },
        });
      }

      return NextResponse.json(
        {
          ok: false,
          error: "未命中型钢支重表",
          data: {
            productType,
            spec: qSpec || specRaw,
            thickness: qThk,
            sourceTable: "steel_profile_price",
          },
        },
        { status: 200 }
      );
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
