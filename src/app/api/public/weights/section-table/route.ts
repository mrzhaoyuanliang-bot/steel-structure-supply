import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  angleSteelRows,
  channelSteelRows,
  hBeamRows,
  iBeamRows,
} from "@/lib/weights/steelSectionFixedTables";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SectionDbRow = {
  spec: string;
  kgPerM: unknown;
};

type SectionDisplayRow = {
  spec: string;
  weightPerPieceKg: number | null;
};

function toText(v: unknown) {
  return String(v ?? "").trim();
}

function toNum(v: unknown) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeSectionSpec(spec: string) {
  return spec.replace(/[×xX]/g, "*").replace(/\s+/g, "").replace(/#\*/g, "#");
}

function sortBySpec(a: { spec: string }, b: { spec: string }) {
  const numsA = (a.spec.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  const numsB = (b.spec.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  const len = Math.max(numsA.length, numsB.length);

  for (let i = 0; i < len; i += 1) {
    const va = numsA[i];
    const vb = numsB[i];
    if (Number.isFinite(va) && Number.isFinite(vb) && va !== vb) return va - vb;
    if (Number.isFinite(va) && !Number.isFinite(vb)) return -1;
    if (!Number.isFinite(va) && Number.isFinite(vb)) return 1;
  }

  return a.spec.localeCompare(b.spec, "zh-CN", { numeric: true, sensitivity: "base" });
}

function getDefaultLength(kind: string) {
  return kind === "h" ? 12 : 6;
}

function buildFallbackRows(kind: string) {
  const source =
    kind === "angle"
      ? angleSteelRows
      : kind === "channel"
        ? channelSteelRows
        : kind === "i"
          ? iBeamRows
          : kind === "h"
            ? hBeamRows
            : [];

  return source
    .map((row) => ({
      spec: normalizeSectionSpec(row.spec),
      weightPerPieceKg: toNum(row.weightPerPiece),
    }))
    .filter((row) => row.spec && row.weightPerPieceKg != null && row.weightPerPieceKg > 0)
    .sort(sortBySpec);
}

function mergeRows(primaryRows: SectionDisplayRow[], fallbackRows: SectionDisplayRow[]) {
  const merged = new Map<string, SectionDisplayRow>();

  for (const row of fallbackRows) {
    if (!row.spec || row.weightPerPieceKg == null || row.weightPerPieceKg <= 0) continue;
    merged.set(row.spec, row);
  }

  for (const row of primaryRows) {
    if (!row.spec || row.weightPerPieceKg == null || row.weightPerPieceKg <= 0) continue;
    merged.set(row.spec, row);
  }

  return Array.from(merged.values()).sort(sortBySpec);
}

export async function GET(req: NextRequest) {
  try {
    const kind = toText(req.nextUrl.searchParams.get("kind"));
    if (!["angle", "channel", "i", "h"].includes(kind)) {
      return NextResponse.json({ ok: true, rows: [] });
    }

    const dbRows = await prisma.$queryRaw<SectionDbRow[]>`
      SELECT spec, kgPerM
      FROM section_weight_row
      WHERE kind = ${kind}
        AND kgPerM > 0
      ORDER BY spec ASC
    `;

    const length = getDefaultLength(kind);
    const rows = (Array.isArray(dbRows) ? dbRows : [])
      .map((row) => {
        const spec = normalizeSectionSpec(toText(row.spec));
        const kgPerM = toNum(row.kgPerM);
        return {
          spec,
          weightPerPieceKg:
            kgPerM != null && kgPerM > 0 ? Number((kgPerM * length).toFixed(3)) : null,
        };
      })
      .filter((row) => row.spec && row.weightPerPieceKg != null && row.weightPerPieceKg > 0)
      .sort(sortBySpec);

    const fallbackRows = buildFallbackRows(kind);
    const mergedRows = mergeRows(rows, fallbackRows);

    return NextResponse.json({
      ok: true,
      rows: mergedRows,
      source: rows.length ? "database+fallback" : "fallback",
    });
  } catch {
    return NextResponse.json({ ok: false, msg: "section table load failed" }, { status: 500 });
  }
}
