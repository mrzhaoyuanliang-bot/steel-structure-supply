import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getParseStrategy, resolveProductCode } from "@/lib/productCatalog";
import {
  filterPublishedSnapshots,
  getMatrixPublishStateMap,
  getPublishStateFromMap,
} from "@/lib/pricing/publishState";
import type { BudgetPublishedOptionPayload, BudgetPublishedSpecMeta } from "@/lib/budget/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LooseRecord = Record<string, unknown>;

function asRecord(value: unknown): LooseRecord | null {
  return value && typeof value === "object" ? (value as LooseRecord) : null;
}

function toStr(value: unknown) {
  return String(value ?? "").trim();
}

function normalizeSpec(value: unknown) {
  return String(value ?? "")
    .trim()
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "");
}

function toNumString(value: unknown): string | null {
  const text = toStr(value);
  if (!text) return null;
  const num = Number(text);
  if (!Number.isFinite(num) || num <= 0) return null;
  return String(num);
}

function normalizeOptionText(value: unknown): string | null {
  const text = normalizeSpec(value);
  return text || null;
}

function splitStarSpec(value: string) {
  return normalizeSpec(value).split("*").filter(Boolean);
}

function splitWidthThickness(specRaw: string) {
  const s = normalizeSpec(specRaw);
  if (!s) return { widthKey: null as string | null, thickness: null as string | null };
  const parts = s.split("*").filter(Boolean);
  if (parts.length < 2) return { widthKey: s, thickness: null };

  const a = parts[0];
  const b = parts[1];
  const na = Number(a);
  const nb = Number(b);

  if (Number.isFinite(na) && Number.isFinite(nb)) {
    if (na <= 30 && nb > 30) return { widthKey: String(nb), thickness: String(na) };
    if (nb <= 30 && na > 30) return { widthKey: String(na), thickness: String(nb) };
  }

  return { widthKey: a || null, thickness: b || null };
}

function uniqueSortedNumbers(values: Iterable<string>) {
  return Array.from(new Set(Array.from(values).filter(Boolean))).sort(
    (a, b) => Number(a) - Number(b)
  );
}

function uniqueSortedStrings(values: Iterable<string>) {
  return Array.from(new Set(Array.from(values).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, "zh-Hans-CN")
  );
}

function getSteelProfileTypeCandidates(productType: string) {
  const out = new Set<string>();
  const push = (value: string) => {
    const next = toStr(value);
    if (next) out.add(next);
  };

  push(productType);

  if (productType === "angle_steel_gi") {
    push("gi_angle");
    push("angle_steel");
  }
  if (productType === "angle_steel") push("gi_angle");
  if (productType === "u_steel_gi") {
    push("channel_gi_steel");
    push("u_steel");
  }
  if (productType === "u_steel") push("channel_steel");
  if (productType === "i_beam_gi") {
    push("i_beam");
    push("i_steel");
    push("i_gi_steel");
  }
  if (productType === "i_beam") push("i_steel");
  if (productType === "h_steel") push("h_beam");

  return Array.from(out);
}

function buildPayload(
  specMetaBySpec: Map<string, BudgetPublishedSpecMeta>,
  materialSet: Set<string>
) {
  const numericOnly = Array.from(specMetaBySpec.keys()).every((item) => /^\d+(\.\d+)?$/.test(item));
  const specOptions = numericOnly
    ? uniqueSortedNumbers(specMetaBySpec.keys())
    : uniqueSortedStrings(specMetaBySpec.keys());
  const thicknessBySpec: Record<string, string[]> = {};
  for (const spec of specOptions) {
    thicknessBySpec[spec] = uniqueSortedNumbers(specMetaBySpec.get(spec)?.thicknesses || []);
  }

  const thicknessOptions = uniqueSortedNumbers(
    Object.values(thicknessBySpec).flatMap((list) => list)
  );

  return {
    specOptions,
    thicknessOptions,
    thicknessBySpec,
    materialOptions: uniqueSortedStrings(materialSet),
    specMetaBySpec: Object.fromEntries(specMetaBySpec.entries()),
  } satisfies BudgetPublishedOptionPayload;
}

function upsertSpecMeta(
  specMetaBySpec: Map<string, BudgetPublishedSpecMeta>,
  next: BudgetPublishedSpecMeta | null
) {
  if (!next?.spec) return;
  const prev = specMetaBySpec.get(next.spec);
  if (prev) {
    prev.thicknesses = uniqueSortedNumbers([...prev.thicknesses, ...next.thicknesses]);
    prev.width = prev.width || next.width || null;
    prev.sideA = prev.sideA || next.sideA || null;
    prev.sideB = prev.sideB || next.sideB || null;
    prev.diameter = prev.diameter || next.diameter || null;
    prev.stripWidth = prev.stripWidth || next.stripWidth || null;
  } else {
    specMetaBySpec.set(next.spec, {
      ...next,
      thicknesses: uniqueSortedNumbers(next.thicknesses),
    });
  }
}

function getPublishedSpecMeta(
  productType: string,
  row: { spec: string | null; spec_json: unknown }
) {
  const strategy = getParseStrategy(productType);
  const rawSpec = normalizeSpec(row.spec);
  const specJson = asRecord(row.spec_json) || {};

  const model = normalizeOptionText(specJson.model);
  const width = toNumString(specJson.width);
  const height = toNumString(specJson.height);
  const diameter = toNumString(specJson.diameter);
  const thickness = toNumString(specJson.thickness);

  if (productType === "round_steel" || productType === "round_gi_steel") {
    const spec = diameter || normalizeOptionText(rawSpec) || null;
    if (!spec) return null;
    return {
      spec,
      thicknesses: [],
      diameter: diameter || spec,
    } satisfies BudgetPublishedSpecMeta;
  }

  if (strategy === "WT") {
    const parts = splitStarSpec(rawSpec);
    const spec = width || normalizeOptionText(parts[0]) || normalizeOptionText(rawSpec);
    const thicknessText = thickness || normalizeOptionText(parts[1]);
    if (!spec) return null;
    return {
      spec,
      thicknesses: thicknessText ? [thicknessText] : [],
      width: width || spec,
    } satisfies BudgetPublishedSpecMeta;
  }

  if (strategy === "AB_C") {
    const parts = splitStarSpec(rawSpec);
    const spec =
      width && height
        ? `${width}*${height}`
        : parts.length >= 2
          ? `${parts[0]}*${parts[1]}`
          : normalizeOptionText(rawSpec);
    const thicknessText = thickness || normalizeOptionText(parts[2]);
    if (!spec) return null;
    const specParts = splitStarSpec(spec);
    return {
      spec,
      thicknesses: thicknessText ? [thicknessText] : [],
      sideA: specParts[0] || null,
      sideB: specParts[1] || null,
    } satisfies BudgetPublishedSpecMeta;
  }

  if (strategy === "MAX_MIN") {
    const parts = splitStarSpec(rawSpec);
    const spec = diameter || normalizeOptionText(parts[0]) || normalizeOptionText(rawSpec);
    const thicknessText = thickness || normalizeOptionText(parts[parts.length - 1]);
    if (!spec) return null;
    return {
      spec,
      thicknesses:
        parts.length >= 2 && thicknessText && thicknessText !== spec ? [thicknessText] : [],
      diameter: diameter || spec,
    } satisfies BudgetPublishedSpecMeta;
  }

  if (strategy === "MODEL_THICKNESS") {
    const parts = splitStarSpec(rawSpec);
    const spec =
      model ||
      (parts.length >= 4 ? parts.slice(0, -1).join("*") : normalizeOptionText(rawSpec)) ||
      null;
    const thicknessText =
      thickness || (parts.length >= 4 ? normalizeOptionText(parts[parts.length - 1]) : null);
    if (!spec) return null;
    return {
      spec,
      thicknesses: thicknessText ? [thicknessText] : [],
    } satisfies BudgetPublishedSpecMeta;
  }

  return rawSpec
    ? ({
        spec: rawSpec,
        thicknesses: [],
      } satisfies BudgetPublishedSpecMeta)
    : null;
}

export async function GET(req: NextRequest) {
  try {
    const productTypeRaw = toStr(req.nextUrl.searchParams.get("productType"));
    if (!productTypeRaw) {
      return NextResponse.json({ ok: false, error: "productType required" }, { status: 400 });
    }

    const productType = resolveProductCode(productTypeRaw) || productTypeRaw;
    const strategy = getParseStrategy(productType);
    const isCOrZSteel = productType === "c_steel" || productType === "z_steel";
    const isPipeProduct = [
      "square_rect_pipe",
      "galvanized_square_rect_pipe",
      "strip_galvanized_square_rect_pipe",
      "zam_square_rect_pipe",
      "pipe_black",
      "pipe_gi",
      "strip_galvanized_round_pipe",
      "zam_round_pipe",
      "spiral_weld_pipe",
    ].includes(productType);
    const isSteelProfileProduct = [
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
    ].includes(productType);
    const isBasePriceWidthProduct =
      strategy === "WT" &&
      ["strip_hot", "strip_galvanized", "coil_galvanized", "coil_color"].includes(productType);

    if (isBasePriceWidthProduct || isCOrZSteel) {
      const rows = await prisma.$queryRaw<Array<{ specJson: unknown }>>(Prisma.sql`
        SELECT specJson
        FROM product_base_price
        WHERE productType = ${productType}
          AND is_published = 1
        ORDER BY updatedAt DESC
        LIMIT 5000
      `);

      const specMetaBySpec = new Map<string, BudgetPublishedSpecMeta>();
      const materialSet = new Set<string>();

      for (const row of rows) {
        const specJson = row.specJson;
        const candidates: unknown[] = [];
        if (Array.isArray(specJson)) {
          candidates.push(...specJson);
        } else if (specJson && typeof specJson === "object") {
          const root = asRecord(specJson) || {};
          const calculatedRows = Array.isArray(root.calculatedRows) ? root.calculatedRows : [];
          if (calculatedRows.length) candidates.push(...calculatedRows);
          else candidates.push(specJson);
        }

        for (const candidate of candidates) {
          const item = asRecord(candidate) || {};
          if (isBasePriceWidthProduct) {
            const widthKeyDirect =
              toNumString(item.width || item.stripWidth || null) || toStr(item.spec || "");
            const thicknessDirect = toNumString(item.thickness || null);

            let spec = widthKeyDirect ? normalizeSpec(widthKeyDirect) : null;
            let thickness = thicknessDirect;

            if (!spec || !thickness) {
              const fallback = toStr(
                item.specFull || item.specification || item.model || item.spec || ""
              );
              if (fallback && fallback.includes("*")) {
                const parsed = splitWidthThickness(fallback);
                spec = spec || parsed.widthKey;
                thickness = thickness || parsed.thickness;
              }
            }

            upsertSpecMeta(
              specMetaBySpec,
              spec
                ? {
                    spec,
                    thicknesses: thickness ? [thickness] : [],
                    width: spec,
                  }
                : null
            );
          } else if (isCOrZSteel) {
            const spec = normalizeOptionText(
              item.specification || item.model || item.spec || item.specFull
            );
            const thickness = toNumString(item.thickness);
            const stripWidth = toNumString(item.stripWidth || item.width);
            upsertSpecMeta(
              specMetaBySpec,
              spec
                ? {
                    spec,
                    thicknesses: thickness ? [thickness] : [],
                    stripWidth,
                  }
                : null
            );
          }

          const material = toStr(item.material);
          if (material) materialSet.add(material);
        }
      }

      return NextResponse.json({ ok: true, data: buildPayload(specMetaBySpec, materialSet) });
    }

    if (isPipeProduct) {
      const snapshotsAll = await prisma.pipeSnapshot.findMany({
        where: { productType },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          factory: true,
          snapshotJson: true,
        },
      });
      const snapshots = await filterPublishedSnapshots(productType, snapshotsAll);

      const specMetaBySpec = new Map<string, BudgetPublishedSpecMeta>();
      const materialSet = new Set<string>();

      for (const snapshot of snapshots) {
        const root = asRecord(snapshot.snapshotJson) || {};
        const rows = Array.isArray(root.rows) ? root.rows : [];

        for (const rawRow of rows) {
          const item = asRecord(rawRow) || {};
          const specRaw = toStr(item.specRaw || item.spec || item.model || item.specification);
          const thickness = toNumString(item.thickness);
          if (!specRaw) continue;

          const parts = splitStarSpec(specRaw);
          let next: BudgetPublishedSpecMeta | null = null;

          if (
            productType === "square_rect_pipe" ||
            productType === "galvanized_square_rect_pipe" ||
            productType === "strip_galvanized_square_rect_pipe" ||
            productType === "zam_square_rect_pipe"
          ) {
            const spec =
              parts.length >= 2 ? `${parts[0]}*${parts[1]}` : normalizeOptionText(specRaw);
            if (spec) {
              const specParts = splitStarSpec(spec);
              next = {
                spec,
                thicknesses: thickness ? [thickness] : [],
                sideA: specParts[0] || null,
                sideB: specParts[1] || null,
              };
            }
          } else {
            const spec =
              parts.length >= 2 ? normalizeOptionText(parts[0]) : normalizeOptionText(specRaw);
            if (spec) {
              next = {
                spec,
                thicknesses: thickness ? [thickness] : [],
                diameter: spec,
              };
            }
          }

          upsertSpecMeta(specMetaBySpec, next);

          const material = toStr(item.material);
          if (material) materialSet.add(material);
        }
      }

      return NextResponse.json({ ok: true, data: buildPayload(specMetaBySpec, materialSet) });
    }

    if (isSteelProfileProduct) {
      const candidateTypes = getSteelProfileTypeCandidates(productType);
      const snapshotsAll = await prisma.steelSnapshot.findMany({
        where: { profileType: { in: candidateTypes } },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          profileType: true,
          factory: true,
          snapshotJson: true,
        },
      });
      const publishStateMap = await getMatrixPublishStateMap({
        productTypes: snapshotsAll.map((snapshot) => snapshot.profileType),
        factories: snapshotsAll.map((snapshot) => snapshot.factory),
      });
      const snapshots = snapshotsAll.filter((snapshot) =>
        getPublishStateFromMap(publishStateMap, snapshot.profileType, snapshot.factory)
      );

      const specMetaBySpec = new Map<string, BudgetPublishedSpecMeta>();
      const materialSet = new Set<string>();

      for (const snapshot of snapshots) {
        const root = asRecord(snapshot.snapshotJson) || {};
        const rows = Array.isArray(root.rows) ? root.rows : [];
        for (const rawRow of rows) {
          const item = asRecord(rawRow) || {};
          const spec = normalizeOptionText(item.spec || item.model || item.specification);
          if (!spec) continue;
          upsertSpecMeta(specMetaBySpec, { spec, thicknesses: [] });
          const material = toStr(item.material);
          if (material) materialSet.add(material);
        }
      }

      if (!specMetaBySpec.size) {
        const rows = await prisma.steelProfilePrice.findMany({
          where: { profileType: { in: candidateTypes } },
          orderBy: { updatedAt: "desc" },
          take: 5000,
          select: {
            spec: true,
            material: true,
          },
        });

        for (const row of rows) {
          const spec = normalizeOptionText(row.spec);
          if (!spec) continue;
          upsertSpecMeta(specMetaBySpec, { spec, thicknesses: [] });
          const material = toStr(row.material);
          if (material) materialSet.add(material);
        }
      }

      return NextResponse.json({ ok: true, data: buildPayload(specMetaBySpec, materialSet) });
    }

    const rows = await prisma.product.findMany({
      where: { productType },
      select: {
        spec: true,
        spec_json: true,
        material: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 5000,
    });

    const specMetaBySpec = new Map<string, BudgetPublishedSpecMeta>();
    const materialSet = new Set<string>();

    for (const row of rows) {
      const meta = getPublishedSpecMeta(productType, {
        spec: row.spec,
        spec_json: row.spec_json,
      });
      if (!meta?.spec) continue;

      upsertSpecMeta(specMetaBySpec, meta);

      const material = toStr(row.material);
      if (material) materialSet.add(material);
    }

    return NextResponse.json({ ok: true, data: buildPayload(specMetaBySpec, materialSet) });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "server error" },
      { status: 500 }
    );
  }
}
