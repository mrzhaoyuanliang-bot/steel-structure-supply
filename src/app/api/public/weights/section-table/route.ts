import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SnapshotRow = {
  spec?: unknown;
  weightPerMeter?: unknown;
  weightPerPiece?: unknown;
  weight?: unknown;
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

async function readLatestSnapshotRows(profileType: string) {
  const latest = await prisma.steelSnapshot.findFirst({
    where: { profileType },
    orderBy: { createdAt: "desc" },
    select: { snapshotJson: true },
  });

  const snapshotJson = latest?.snapshotJson as { rows?: SnapshotRow[] } | SnapshotRow[] | null;
  if (Array.isArray(snapshotJson)) return snapshotJson;
  if (snapshotJson && Array.isArray(snapshotJson.rows)) return snapshotJson.rows;
  return [];
}

function getSectionTypes(kind: string) {
  if (kind === "angle") return ["angle_steel", "angle_steel_gi"];
  if (kind === "channel") return ["u_steel", "u_steel_gi", "channel_gi_steel"];
  if (kind === "i") return ["i_beam", "i_beam_gi", "i_steel", "i_steel_gi"];
  if (kind === "h") return ["h_steel", "h_beam"];
  return [];
}

export async function GET(req: NextRequest) {
  try {
    const kind = toText(req.nextUrl.searchParams.get("kind"));
    const profileTypes = getSectionTypes(kind);
    if (!profileTypes.length) {
      return NextResponse.json({ ok: true, rows: [] });
    }

    const snapshots = await Promise.all(
      profileTypes.map((profileType) => readLatestSnapshotRows(profileType))
    );
    const merged = snapshots.flat();
    const deduped = new Map<string, { spec: string; weightPerPieceKg: number | null }>();

    for (const row of merged) {
      const rawSpec = normalizeSectionSpec(toText(row?.spec));
      if (!rawSpec) continue;

      const weight =
        toNum(row?.weightPerPiece) ?? toNum(row?.weightPerMeter) ?? toNum(row?.weight) ?? null;

      if (!deduped.has(rawSpec)) {
        deduped.set(rawSpec, {
          spec: rawSpec,
          weightPerPieceKg: weight != null && weight > 0 ? weight : null,
        });
      } else if (weight != null && weight > 0) {
        const existing = deduped.get(rawSpec);
        if (existing && (existing.weightPerPieceKg == null || existing.weightPerPieceKg <= 0)) {
          deduped.set(rawSpec, { spec: rawSpec, weightPerPieceKg: weight });
        }
      }
    }

    const rows = Array.from(deduped.values()).sort(sortBySpec);
    return NextResponse.json({ ok: true, rows });
  } catch {
    return NextResponse.json({ ok: false, msg: "section table load failed" }, { status: 500 });
  }
}
