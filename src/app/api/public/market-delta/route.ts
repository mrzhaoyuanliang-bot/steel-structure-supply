// src/app/api/public/market-delta/route.ts
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { filterPublishedSnapshots } from "@/lib/pricing/publishState";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LooseRecord = Record<string, unknown>;

const PIPE_TYPES = new Set([
  "square_rect_pipe",
  "galvanized_square_rect_pipe",
  "strip_galvanized_square_rect_pipe",
  "zam_square_rect_pipe",
  "pipe_black",
  "pipe_gi",
  "strip_galvanized_round_pipe",
  "zam_round_pipe",
  "spiral_weld_pipe",
]);

const PROFILE_TYPES = new Set([
  "angle_steel",
  "angle_steel_gi",
  "u_steel",
  "u_steel_gi",
  "h_steel",
  "i_beam",
  "i_beam_gi",
  "flat_bar",
  "flat_hot_steel",
  "flat_gi_steel",
  "round_steel",
  "round_gi_steel",
]);

function toStr(v: unknown) {
  return String(v ?? "").trim();
}

function asRecord(v: unknown): LooseRecord {
  return v && typeof v === "object" ? (v as LooseRecord) : {};
}

function toNum(v: unknown): number | null {
  const n =
    typeof v === "number"
      ? v
      : Number(
          String(v ?? "")
            .replace(/,/g, "")
            .trim()
        );
  return Number.isFinite(n) ? n : null;
}

function normSpec(v: unknown) {
  return toStr(v).replace(/[×xX]/g, "*").replace(/\s+/g, "").toLowerCase();
}

function normMaterial(v: unknown) {
  return toStr(v).replace(/\s+/g, "").toUpperCase();
}

function materialGrade(value: string) {
  return value.match(/Q\d{3}|DX\d{2}D|SGCC/)?.[0] || "";
}

function profileMainSpec(value: string) {
  return value.match(/^\d+(?:\.\d+)?#/)?.[0] || "";
}

function getChinaDayRange() {
  const now = new Date();
  const chinaNow = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const chinaYear = chinaNow.getUTCFullYear();
  const chinaMonth = chinaNow.getUTCMonth();
  const chinaDate = chinaNow.getUTCDate();
  const todayStartMs = Date.UTC(chinaYear, chinaMonth, chinaDate) - 8 * 60 * 60 * 1000;
  const todayEndMs = todayStartMs + 24 * 60 * 60 * 1000;
  return {
    todayStart: new Date(todayStartMs),
    todayEnd: new Date(todayEndMs),
  };
}

function getSnapshotRows(snapshotJson: unknown): LooseRecord[] {
  const json = asRecord(snapshotJson);
  const rows = Array.isArray(json.rows)
    ? json.rows
    : Array.isArray(json.calculatedRows)
      ? json.calculatedRows
      : [];
  return rows.map((item) => asRecord(item)).filter(Boolean);
}

function scoreMatchedRow(
  row: LooseRecord,
  fallback: { warehouseName: string; factory: string },
  params: {
    spec: string;
    material: string;
    warehouseName: string;
    factory: string;
  },
  options: { allowProfileMainSpecFallback?: boolean } = {}
) {
  const rowSpecCandidates = [normSpec(row.specRaw), normSpec(row.spec)].filter(Boolean);
  const isExactSpecMatch = rowSpecCandidates.includes(params.spec);
  const mainSpec = options.allowProfileMainSpecFallback ? profileMainSpec(params.spec) : "";
  const isMainSpecMatch = Boolean(mainSpec && rowSpecCandidates.includes(mainSpec));
  if (!isExactSpecMatch && !isMainSpecMatch) return null;

  const rowWarehouse = toStr(row.warehouseName) || fallback.warehouseName;
  const rowFactory = toStr(row.factory) || fallback.factory;
  const rowMaterial = normMaterial(row.material);

  let score = isExactSpecMatch ? 10 : 8;

  if (params.material && rowMaterial) {
    if (rowMaterial === params.material) {
      score += 6;
    } else if (
      materialGrade(rowMaterial) &&
      materialGrade(rowMaterial) === materialGrade(params.material)
    ) {
      score += 4;
    } else {
      return null;
    }
  } else {
    score += 1;
  }

  if (params.warehouseName && rowWarehouse) {
    score += rowWarehouse === params.warehouseName ? 3 : 0;
  }

  if (params.factory && rowFactory) {
    score += rowFactory === params.factory ? 3 : 0;
  }

  return score;
}

function findBestMatchedRow(
  rows: LooseRecord[],
  fallback: { warehouseName: string; factory: string },
  params: {
    spec: string;
    material: string;
    warehouseName: string;
    factory: string;
  },
  options: { allowProfileMainSpecFallback?: boolean } = {}
) {
  let best: { row: LooseRecord; score: number } | null = null;
  for (const row of rows) {
    const score = scoreMatchedRow(row, fallback, params, options);
    if (score == null) continue;
    if (!best || score > best.score) best = { row, score };
  }
  return best?.row || null;
}

async function getStructuredTrend(params: {
  productType: string;
  spec: string;
  material: string;
  warehouseName: string;
  factory: string;
}) {
  const { todayStart } = getChinaDayRange();
  const isPipe = PIPE_TYPES.has(params.productType);
  const isProfile = PROFILE_TYPES.has(params.productType);
  if (!isPipe && !isProfile) return null;

  const snapshotsAll = isPipe
    ? await prisma.pipeSnapshot.findMany({
        where: { productType: params.productType },
        orderBy: { createdAt: "desc" },
        take: 80,
        select: {
          createdAt: true,
          warehouseName: true,
          factory: true,
          snapshotJson: true,
        },
      })
    : await prisma.steelSnapshot.findMany({
        where: { profileType: params.productType },
        orderBy: { createdAt: "desc" },
        take: 80,
        select: {
          createdAt: true,
          warehouseName: true,
          factory: true,
          snapshotJson: true,
        },
      });
  const snapshots = await filterPublishedSnapshots(params.productType, snapshotsAll);

  let todayPrice: number | null = null;
  let todayAt: Date | null = null;
  let prevPrice: number | null = null;
  let prevAt: Date | null = null;

  for (const snapshot of snapshots) {
    const fallback = {
      warehouseName: toStr(snapshot.warehouseName),
      factory: toStr(snapshot.factory),
    };
    const rows = getSnapshotRows(snapshot.snapshotJson);
    const matched = findBestMatchedRow(rows, fallback, params, {
      allowProfileMainSpecFallback: isProfile,
    });
    if (!matched) continue;

    const price = toNum(matched.priceTax);
    if (price == null || price <= 0) continue;

    if (!todayPrice && snapshot.createdAt >= todayStart) {
      todayPrice = price;
      todayAt = snapshot.createdAt;
      continue;
    }

    if (todayPrice != null && snapshot.createdAt < todayStart) {
      prevPrice = price;
      prevAt = snapshot.createdAt;
      break;
    }
  }

  if (todayPrice == null) {
    return {
      ok: true,
      hasToday: false,
    };
  }

  return {
    ok: true,
    hasToday: true,
    todayPrice,
    todayAt,
    prevPrice,
    prevAt,
    delta: prevPrice == null ? null : todayPrice - prevPrice,
  };
}

async function getBaseTrend(params: { productType: string; warehouseName: string }) {
  const whFilter = params.warehouseName
    ? Prisma.sql`AND TRIM(warehouseName) = TRIM(${params.warehouseName})`
    : Prisma.empty;

  const { todayStart, todayEnd } = getChinaDayRange();

  const todayRows = await prisma.$queryRaw<
    Array<{ basePrice: number; snapshotAt: Date; warehouseName: string | null }>
  >(Prisma.sql`
      SELECT basePrice, snapshotAt, warehouseName
      FROM market_base_price_snapshot
      WHERE productType = ${params.productType}
        AND snapshotAt >= ${todayStart}
        AND snapshotAt < ${todayEnd}
        ${whFilter}
      ORDER BY snapshotAt DESC
      LIMIT 1
    `);

  if (!todayRows.length) {
    return { ok: true, hasToday: false };
  }

  const today = todayRows[0];

  const prevRows = await prisma.$queryRaw<
    Array<{ basePrice: number; snapshotAt: Date; warehouseName: string | null }>
  >(Prisma.sql`
      SELECT basePrice, snapshotAt, warehouseName
      FROM market_base_price_snapshot
      WHERE productType = ${params.productType}
        AND snapshotAt < ${todayStart}
        ${whFilter}
      ORDER BY snapshotAt DESC
      LIMIT 1
    `);

  if (!prevRows.length) {
    return {
      ok: true,
      hasToday: true,
      todayPrice: Number(today.basePrice),
      todayAt: today.snapshotAt,
      prevPrice: null,
      prevAt: null,
      delta: null,
    };
  }

  const prev = prevRows[0];
  return {
    ok: true,
    hasToday: true,
    todayPrice: Number(today.basePrice),
    todayAt: today.snapshotAt,
    prevPrice: Number(prev.basePrice),
    prevAt: prev.snapshotAt,
    delta: Number(today.basePrice) - Number(prev.basePrice),
  };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const productType = toStr(searchParams.get("productType"));
    const warehouseName = toStr(searchParams.get("warehouseName"));
    const factory = toStr(searchParams.get("factory"));
    const spec = normSpec(searchParams.get("spec"));
    const material = normMaterial(searchParams.get("material"));

    if (!productType) {
      return NextResponse.json({ ok: false, msg: "缺少 productType" }, { status: 400 });
    }

    const structured =
      spec && (PIPE_TYPES.has(productType) || PROFILE_TYPES.has(productType))
        ? await getStructuredTrend({
            productType,
            spec,
            material,
            warehouseName,
            factory,
          })
        : null;

    if (structured) {
      return NextResponse.json(structured);
    }

    return NextResponse.json(await getBaseTrend({ productType, warehouseName }));
  } catch (err: unknown) {
    console.error("market-delta error:", err);
    return NextResponse.json(
      { ok: false, msg: err instanceof Error ? err.message : "服务器错误" },
      { status: 500 }
    );
  }
}
