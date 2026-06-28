// src/lib/steelWeight.ts

import { getCatalogItem } from "@/lib/productCatalog";
import {
  ANGLE_WEIGHT_CATALOG,
  CHANNEL_WEIGHT_CATALOG,
  DEFAULT_LENGTH_METER,
  H_BEAM_WEIGHT_CATALOG,
  I_BEAM_WEIGHT_CATALOG,
  ROUND_PIPE_ALIAS_TO_DIAMETER,
  type WeightMeterCatalogEntry,
  type WeightRangeCatalogEntry,
} from "@/lib/steelWeightCatalog";
import {
  calcFlatBarKgPerMeter,
  calcRectPipeKgPerMeter,
  calcRoundBarKgPerMeter,
  calcRoundPipeKgPerMeter,
  calcStripKgPerMeter,
} from "@/lib/steelWeightFormula";
import { getSteelHashRangeWeight, parseSteelHashRangeSpec } from "@/lib/specParser";

export type WeightUnit = "kg/m" | "kg/pcs";

export interface WeightResult {
  kgPerMeter?: number;
  kgPerPiece?: number;
  defaultLengthMeter?: number;
  displayValue?: number;
  displayUnit?: WeightUnit;
  source: "formula" | "catalog" | "pending";
  note?: string;
}

export type WeightRowLike = {
  weightPerMeter?: number | null;
  weightPerPiece?: number | null;
  pieceLengthM?: number | null;
};

type ProductWeightRowLike = WeightRowLike & {
  productType?: string | null;
  spec?: string | null;
  thickness?: string | number | null;
};

type ResolveSteelWeightInput = {
  productType?: string | null;
  spec?: string | null;
  dimensions?: {
    diameterMm?: number | null;
    outerDiameterMm?: number | null;
    thicknessMm?: number | null;
    widthMm?: number | null;
    sideAMm?: number | null;
    sideBMm?: number | null;
    stripWidthMm?: number | null;
  };
  lengthMeter?: number | null;
};

function round(value: number, digits = 3) {
  const base = 10 ** digits;
  return Math.round(value * base) / base;
}

function toPositiveNumber(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function normalizeSpec(input: string) {
  return String(input || "")
    .trim()
    .replace(/[ΦφØ]/g, "")
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "");
}

function extractNumbers(input: string) {
  return (normalizeSpec(input).match(/\d+(?:\.\d+)?/g) || [])
    .map(Number)
    .filter((n) => Number.isFinite(n));
}

function normalizeModelKey(input: string) {
  return String(input || "")
    .trim()
    .toLowerCase();
}

function resolveLength(inputLength: number | null | undefined, defaultLength: number) {
  const n = Number(inputLength);
  return Number.isFinite(n) && n > 0 ? n : defaultLength;
}

function buildFormulaResult(params: {
  kgPerMeter: number;
  displayUnit: WeightUnit;
  defaultLengthMeter?: number;
  source?: WeightResult["source"];
  note?: string;
}): WeightResult {
  const kgPerMeter = round(params.kgPerMeter, 3);
  const source = params.source || "formula";
  const defaultLengthMeter = toPositiveNumber(params.defaultLengthMeter);
  const kgPerPiece =
    defaultLengthMeter != null ? round(kgPerMeter * defaultLengthMeter, 3) : undefined;
  const displayUnit = params.displayUnit;
  const displayValue = displayUnit === "kg/pcs" ? (kgPerPiece ?? undefined) : kgPerMeter;

  return {
    kgPerMeter,
    kgPerPiece,
    defaultLengthMeter: defaultLengthMeter ?? undefined,
    displayValue,
    displayUnit,
    source,
    note: params.note,
  };
}

function buildPendingResult(note: string, defaultLengthMeter?: number): WeightResult {
  return {
    source: "pending",
    note,
    defaultLengthMeter: defaultLengthMeter ?? undefined,
  };
}

function getRoundPipeDiameterFromToken(input: string): number | null {
  const normalized = normalizeSpec(input);
  if (!normalized) return null;
  const head = normalized.split("*").filter(Boolean)[0] || normalized;
  if (ROUND_PIPE_ALIAS_TO_DIAMETER[head]) return ROUND_PIPE_ALIAS_TO_DIAMETER[head];
  return toPositiveNumber(head.match(/\d+(?:\.\d+)?/)?.[0] ?? null);
}

function parseRoundPipeParams(input: ResolveSteelWeightInput) {
  const spec = normalizeSpec(input.spec || "");
  const numbers = extractNumbers(spec);
  const thicknessMm =
    toPositiveNumber(input.dimensions?.thicknessMm) ??
    (numbers.length >= 2 ? toPositiveNumber(numbers[numbers.length - 1]) : null);
  const outerDiameterMm =
    toPositiveNumber(input.dimensions?.outerDiameterMm) ??
    toPositiveNumber(input.dimensions?.diameterMm) ??
    getRoundPipeDiameterFromToken(spec);
  return { outerDiameterMm, thicknessMm };
}

function parseRectPipeParams(input: ResolveSteelWeightInput) {
  const spec = normalizeSpec(input.spec || "");
  const numbers = extractNumbers(spec);
  return {
    sideAMm: toPositiveNumber(input.dimensions?.sideAMm) ?? toPositiveNumber(numbers[0]),
    sideBMm: toPositiveNumber(input.dimensions?.sideBMm) ?? toPositiveNumber(numbers[1]),
    thicknessMm: toPositiveNumber(input.dimensions?.thicknessMm) ?? toPositiveNumber(numbers[2]),
  };
}

function parseFlatBarParams(input: ResolveSteelWeightInput) {
  const spec = normalizeSpec(input.spec || "");
  const numbers = extractNumbers(spec);
  return {
    widthMm: toPositiveNumber(input.dimensions?.widthMm) ?? toPositiveNumber(numbers[0]),
    thicknessMm: toPositiveNumber(input.dimensions?.thicknessMm) ?? toPositiveNumber(numbers[1]),
  };
}

function parseRoundBarParams(input: ResolveSteelWeightInput) {
  const spec = normalizeSpec(input.spec || "");
  const numbers = extractNumbers(spec);
  return {
    diameterMm:
      toPositiveNumber(input.dimensions?.diameterMm) ??
      toPositiveNumber(input.dimensions?.outerDiameterMm) ??
      toPositiveNumber(numbers[0]),
  };
}

function findCatalogEntryBySpec<T extends { aliases?: string[] }>(
  catalog: Record<string, T>,
  spec: string
) {
  const normalized = normalizeModelKey(spec);
  if (!normalized) return null;

  const parsed = parseSteelHashRangeSpec(normalized);
  const candidates = new Set<string>([
    normalized,
    normalizeModelKey(parsed.model || ""),
    normalizeModelKey(parsed.normalizedCompact || ""),
    normalizeModelKey(parsed.normalizedStarred || ""),
  ]);

  for (const [key, value] of Object.entries(catalog)) {
    if (candidates.has(normalizeModelKey(key))) return { key, value };
    if ((value.aliases || []).some((alias) => candidates.has(normalizeModelKey(alias)))) {
      return { key, value };
    }
  }

  return null;
}

function calcRangeCatalogWeight(
  spec: string,
  catalog: Record<string, WeightRangeCatalogEntry>,
  inputLengthMeter: number | null | undefined,
  defaultLengthMeter: number
): WeightResult | null {
  const normalized = normalizeSpec(spec);
  if (!normalized) return null;

  const rangeWeight = getSteelHashRangeWeight(normalized);
  const hit = findCatalogEntryBySpec(catalog, normalized);

  if (rangeWeight != null) {
    const sourceLength = hit?.value.defaultLengthMeter || defaultLengthMeter;
    const length = resolveLength(inputLengthMeter, sourceLength);
    const kgPerMeter = rangeWeight / sourceLength;
    return {
      kgPerMeter: round(kgPerMeter, 3),
      kgPerPiece: round(kgPerMeter * length, 3),
      defaultLengthMeter: length,
      displayValue: round(kgPerMeter * length, 3),
      displayUnit: "kg/pcs",
      source: "catalog",
    };
  }

  if (!hit) return null;
  const avgKgPerPiece = (hit.value.minKgPerPiece + hit.value.maxKgPerPiece) / 2;
  const sourceLength = hit.value.defaultLengthMeter || defaultLengthMeter;
  const length = resolveLength(inputLengthMeter, sourceLength);
  const kgPerMeter = avgKgPerPiece / sourceLength;
  return {
    kgPerMeter: round(kgPerMeter, 3),
    kgPerPiece: round(kgPerMeter * length, 3),
    defaultLengthMeter: length,
    displayValue: round(kgPerMeter * length, 3),
    displayUnit: "kg/pcs",
    source: "catalog",
  };
}

function calcMeterCatalogWeight(
  spec: string,
  catalog: Record<string, WeightMeterCatalogEntry>,
  defaultLengthMeter: number,
  pendingNote: string
): WeightResult {
  const hit = findCatalogEntryBySpec(catalog, spec);
  if (!hit) return buildPendingResult(pendingNote, defaultLengthMeter);
  const length = resolveLength(defaultLengthMeter, hit.value.defaultLengthMeter || defaultLengthMeter);
  return {
    kgPerMeter: round(hit.value.kgPerMeter, 3),
    kgPerPiece: round(hit.value.kgPerMeter * length, 3),
    defaultLengthMeter: length,
    displayValue: round(hit.value.kgPerMeter * length, 3),
    displayUnit: "kg/pcs",
    source: "catalog",
  };
}

function getCzStripWidth(productType: string, spec: string) {
  const item = getCatalogItem(productType);
  if (!item) return null;
  const normalized = normalizeSpec(spec);
  const numbers = extractNumbers(normalized);
  if (numbers.length < 2) return null;
  const thicknessMm = toPositiveNumber(numbers[numbers.length - 1]);
  if (thicknessMm == null) return null;
  const model = numbers.slice(0, -1).join("*");
  const hit = (item.specList || []).find((row) => normalizeSpec(row.size) === normalizeSpec(model));
  const stripWidthMm =
    toPositiveNumber(hit?.stripWidth) ??
    (() => {
      if (!Array.isArray(item.modelList) || !Array.isArray(item.widthList)) return null;
      const index = item.modelList.findIndex((row) => normalizeSpec(row) === normalizeSpec(model));
      return index >= 0 ? toPositiveNumber(item.widthList[index]) : null;
    })();

  if (stripWidthMm == null) return null;
  return { stripWidthMm, thicknessMm };
}

export function isPipeType(productType?: string | null) {
  const pt = String(productType || "").trim();
  return [
    "pipe_black",
    "pipe_gi",
    "strip_galvanized_round_pipe",
    "zam_round_pipe",
    "spiral_weld_pipe",
    "square_rect_pipe",
    "galvanized_square_rect_pipe",
    "strip_galvanized_square_rect_pipe",
    "zam_square_rect_pipe",
  ].includes(pt);
}

export function isProfileType(productType?: string | null) {
  const pt = String(productType || "").trim();
  return [
    "angle_steel",
    "angle_steel_gi",
    "u_steel",
    "u_steel_gi",
    "channel_steel",
    "channel_gi_steel",
    "i_beam",
    "i_beam_gi",
    "i_steel",
    "i_steel_gi",
    "h_steel",
    "h_beam",
  ].includes(pt);
}

export function isMeterOnlySteelType(productType?: string | null) {
  const pt = String(productType || "").trim();
  return pt === "round_steel" || pt === "round_gi_steel";
}

function isFlatBarType(productType?: string | null) {
  const pt = String(productType || "").trim();
  return pt === "flat_bar" || pt === "flat_hot_steel" || pt === "flat_gi_steel";
}

function isPendingProfileType(productType?: string | null) {
  const pt = String(productType || "").trim();
  return pt === "h_steel" || pt === "h_beam";
}

function isHashRangeProfileType(productType?: string | null) {
  const pt = String(productType || "").trim();
  return (
    pt === "angle_steel" ||
    pt === "angle_steel_gi" ||
    pt === "u_steel" ||
    pt === "u_steel_gi" ||
    pt === "channel_steel" ||
    pt === "channel_gi_steel" ||
    pt === "i_beam" ||
    pt === "i_beam_gi" ||
    pt === "i_steel" ||
    pt === "i_steel_gi" ||
    pt === "h_steel" ||
    pt === "h_beam"
  );
}

function prefersPieceDisplay(productType?: string | null) {
  const pt = String(productType || "").trim();
  if (!pt) return false;
  if (isPendingProfileType(pt)) return false;
  if (isPipeType(pt)) return true;
  if (isFlatBarType(pt)) return true;
  return isProfileType(pt);
}

export function getDefaultPieceLengthMeter(productType?: string | null) {
  const pt = String(productType || "").trim();

  if (
    pt === "pipe_black" ||
    pt === "pipe_gi" ||
    pt === "strip_galvanized_round_pipe" ||
    pt === "zam_round_pipe" ||
    pt === "spiral_weld_pipe"
  ) {
    return DEFAULT_LENGTH_METER.roundPipe;
  }

  if (
    pt === "square_rect_pipe" ||
    pt === "galvanized_square_rect_pipe" ||
    pt === "strip_galvanized_square_rect_pipe" ||
    pt === "zam_square_rect_pipe"
  ) {
    return DEFAULT_LENGTH_METER.rectPipe;
  }

  if (pt === "c_steel" || pt === "z_steel" || isFlatBarType(pt)) {
    return DEFAULT_LENGTH_METER.flatBar;
  }

  if (pt === "angle_steel" || pt === "angle_steel_gi") {
    return DEFAULT_LENGTH_METER.angle;
  }

  if (
    pt === "u_steel" ||
    pt === "u_steel_gi" ||
    pt === "channel_steel" ||
    pt === "channel_gi_steel"
  ) {
    return DEFAULT_LENGTH_METER.channel;
  }

  if (pt === "i_beam" || pt === "i_beam_gi" || pt === "i_steel" || pt === "i_steel_gi") {
    return DEFAULT_LENGTH_METER.iBeam;
  }

  if (pt === "h_steel" || pt === "h_beam") {
    return DEFAULT_LENGTH_METER.hBeam;
  }

  return null;
}

function buildCalcSpec(
  productType?: string | null,
  spec?: string | null,
  thickness?: string | number | null
) {
  const pt = String(productType || "").trim();
  const specText = String(spec || "").trim();
  const thicknessText = String(thickness ?? "").trim();

  if (!specText) return specText;
  if (!thicknessText) return specText;

  if (isPipeType(pt) || pt === "c_steel" || pt === "z_steel" || isFlatBarType(pt)) {
    return `${specText}*${thicknessText}`;
  }

  return specText;
}

export function calcRoundBarWeight(input: {
  diameterMm: number;
  lengthMeter?: number | null;
}): WeightResult | null {
  const kgPerMeter = calcRoundBarKgPerMeter(input.diameterMm);
  if (kgPerMeter == null) return null;
  return buildFormulaResult({
    kgPerMeter,
    defaultLengthMeter: resolveLength(input.lengthMeter, DEFAULT_LENGTH_METER.flatBar),
    displayUnit: "kg/pcs",
    source: "formula",
  });
}

export function calcRoundPipeWeight(input: {
  outerDiameterMm: number;
  thicknessMm: number;
  lengthMeter?: number | null;
}): WeightResult | null {
  const kgPerMeter = calcRoundPipeKgPerMeter(input.outerDiameterMm, input.thicknessMm);
  if (kgPerMeter == null) return null;
  return buildFormulaResult({
    kgPerMeter,
    defaultLengthMeter: resolveLength(input.lengthMeter, DEFAULT_LENGTH_METER.roundPipe),
    displayUnit: "kg/pcs",
  });
}

export function calcRectPipeWeight(input: {
  sideAMm: number;
  sideBMm: number;
  thicknessMm: number;
  lengthMeter?: number | null;
}): WeightResult | null {
  const kgPerMeter = calcRectPipeKgPerMeter(input.sideAMm, input.sideBMm, input.thicknessMm);
  if (kgPerMeter == null) return null;
  return buildFormulaResult({
    kgPerMeter,
    defaultLengthMeter: resolveLength(input.lengthMeter, DEFAULT_LENGTH_METER.rectPipe),
    displayUnit: "kg/pcs",
  });
}

export function calcFlatBarWeight(input: {
  widthMm: number;
  thicknessMm: number;
  lengthMeter?: number | null;
}): WeightResult | null {
  const kgPerMeter = calcFlatBarKgPerMeter(input.widthMm, input.thicknessMm);
  if (kgPerMeter == null) return null;
  return buildFormulaResult({
    kgPerMeter,
    defaultLengthMeter: resolveLength(input.lengthMeter, DEFAULT_LENGTH_METER.flatBar),
    displayUnit: "kg/pcs",
  });
}

export function calcAngleWeight(spec: string, lengthMeter?: number | null): WeightResult | null {
  return calcRangeCatalogWeight(
    spec,
    ANGLE_WEIGHT_CATALOG,
    lengthMeter,
    DEFAULT_LENGTH_METER.angle
  );
}

export function calcChannelWeight(spec: string, lengthMeter?: number | null): WeightResult | null {
  return calcRangeCatalogWeight(
    spec,
    CHANNEL_WEIGHT_CATALOG,
    lengthMeter,
    DEFAULT_LENGTH_METER.channel
  );
}

export function calcIBeamWeight(spec: string, lengthMeter?: number | null): WeightResult | null {
  return calcRangeCatalogWeight(
    spec,
    I_BEAM_WEIGHT_CATALOG,
    lengthMeter,
    DEFAULT_LENGTH_METER.iBeam
  );
}

export function calcHBeamWeight(spec: string, lengthMeter?: number | null): WeightResult {
  return calcMeterCatalogWeight(
    spec,
    H_BEAM_WEIGHT_CATALOG,
    resolveLength(lengthMeter, DEFAULT_LENGTH_METER.hBeam),
    "H型钢米重待补充"
  );
}

export function resolveSteelWeight(input: ResolveSteelWeightInput): WeightResult | null {
  const productType = String(input.productType || "").trim();
  const spec = normalizeSpec(input.spec || "");

  if (!productType && !spec) return null;

  if (productType === "round_steel" || productType === "round_gi_steel") {
    const { diameterMm } = parseRoundBarParams(input);
    return diameterMm != null
      ? calcRoundBarWeight({ diameterMm, lengthMeter: input.lengthMeter })
      : null;
  }

  if (
    productType === "pipe_black" ||
    productType === "pipe_gi" ||
    productType === "strip_galvanized_round_pipe" ||
    productType === "zam_round_pipe" ||
    productType === "spiral_weld_pipe"
  ) {
    const { outerDiameterMm, thicknessMm } = parseRoundPipeParams(input);
    return outerDiameterMm != null && thicknessMm != null
      ? calcRoundPipeWeight({
          outerDiameterMm,
          thicknessMm,
          lengthMeter: input.lengthMeter,
        })
      : null;
  }

  if (
    productType === "square_rect_pipe" ||
    productType === "galvanized_square_rect_pipe" ||
    productType === "strip_galvanized_square_rect_pipe" ||
    productType === "zam_square_rect_pipe"
  ) {
    const { sideAMm, sideBMm, thicknessMm } = parseRectPipeParams(input);
    return sideAMm != null && sideBMm != null && thicknessMm != null
      ? calcRectPipeWeight({ sideAMm, sideBMm, thicknessMm, lengthMeter: input.lengthMeter })
      : null;
  }

  if (
    productType === "flat_bar" ||
    productType === "flat_hot_steel" ||
    productType === "flat_gi_steel"
  ) {
    const { widthMm, thicknessMm } = parseFlatBarParams(input);
    return widthMm != null && thicknessMm != null
      ? calcFlatBarWeight({ widthMm, thicknessMm, lengthMeter: input.lengthMeter })
      : null;
  }

  if (productType === "angle_steel" || productType === "angle_steel_gi") {
    return calcAngleWeight(spec, input.lengthMeter);
  }

  if (
    productType === "u_steel" ||
    productType === "u_steel_gi" ||
    productType === "channel_steel" ||
    productType === "channel_gi_steel"
  ) {
    return calcChannelWeight(spec, input.lengthMeter);
  }

  if (
    productType === "i_beam" ||
    productType === "i_beam_gi" ||
    productType === "i_steel" ||
    productType === "i_steel_gi"
  ) {
    return calcIBeamWeight(spec, input.lengthMeter);
  }

  if (productType === "h_steel" || productType === "h_beam") {
    return calcHBeamWeight(spec, input.lengthMeter);
  }

  if (productType === "c_steel" || productType === "z_steel") {
    const parsed = getCzStripWidth(productType, spec);
    if (!parsed) return null;
    const kgPerMeter = calcStripKgPerMeter(parsed.stripWidthMm, parsed.thicknessMm);
    if (kgPerMeter == null) return null;
    return buildFormulaResult({ kgPerMeter, displayUnit: "kg/m" });
  }

  if (
    productType.includes("strip") ||
    productType.includes("coil") ||
    productType.includes("sheet") ||
    productType.includes("plate")
  ) {
    const { widthMm, thicknessMm } = parseFlatBarParams(input);
    if (widthMm == null || thicknessMm == null) return null;
    const kgPerMeter = calcStripKgPerMeter(widthMm, thicknessMm);
    return kgPerMeter != null ? buildFormulaResult({ kgPerMeter, displayUnit: "kg/m" }) : null;
  }

  return null;
}

export function formatWeightDisplay(result: WeightResult | null | undefined) {
  if (!result) return "—";
  if (result.source === "pending") return result.note || "待补充";
  if (result.displayValue == null || !result.displayUnit) return "—";
  return `${result.displayValue.toFixed(3)} ${result.displayUnit}`;
}

export function resolveWeightResultFromRow(row: WeightRowLike): WeightResult | null {
  const kgPerMeter = toPositiveNumber(row.weightPerMeter);
  const kgPerPiece = toPositiveNumber(row.weightPerPiece);
  const defaultLengthMeter = toPositiveNumber(row.pieceLengthM) ?? DEFAULT_LENGTH_METER.roundPipe;

  if (kgPerPiece != null) {
    return {
      kgPerMeter: kgPerMeter ?? round(kgPerPiece / defaultLengthMeter, 3),
      kgPerPiece: round(kgPerPiece, 3),
      defaultLengthMeter,
      displayValue: round(kgPerPiece, 3),
      displayUnit: "kg/pcs",
      source: "catalog",
    };
  }

  if (kgPerMeter != null) {
    return {
      kgPerMeter: round(kgPerMeter, 3),
      displayValue: round(kgPerMeter, 3),
      displayUnit: "kg/m",
      source: "catalog",
    };
  }

  return null;
}

export function formatWeightDisplayFromRow(row: WeightRowLike) {
  const resolved = resolveWeightResultFromRow(row);
  if (!resolved) return null;
  return formatWeightDisplay(resolved).replace("kg/pcs", "kg/支");
}

export function formatWeightDisplayForProductRow(row: ProductWeightRowLike) {
  const productType = String(row.productType || "").trim();
  const weightPerPiece = toPositiveNumber(row.weightPerPiece);
  const weightPerMeter = toPositiveNumber(row.weightPerMeter);
  const pieceLengthM =
    toPositiveNumber(row.pieceLengthM) ?? getDefaultPieceLengthMeter(productType);
  const calcSpec = buildCalcSpec(productType, row.spec, row.thickness);
  const resolved = resolveSteelWeight({
    productType,
    spec: calcSpec,
    lengthMeter: pieceLengthM,
  });

  if (isHashRangeProfileType(productType)) {
    if (!resolved || resolved.source === "pending" || resolved.displayUnit !== "kg/pcs") {
      return null;
    }
    return formatWeightDisplay({
      ...resolved,
      displayValue: resolved.kgPerPiece ?? resolved.displayValue,
      displayUnit: "kg/pcs",
    }).replace("kg/pcs", "kg/支");
  }

  if (weightPerPiece != null) {
    return formatWeightDisplayFromRow({
      weightPerMeter,
      weightPerPiece,
      pieceLengthM,
    });
  }

  if (isPendingProfileType(productType)) {
    if (!resolved || resolved.source === "pending" || resolved.displayUnit !== "kg/pcs") {
      return null;
    }
    return formatWeightDisplay(resolved).replace("kg/pcs", "kg/支");
  }

  if (prefersPieceDisplay(productType) && weightPerMeter != null && pieceLengthM != null) {
    return formatWeightDisplayFromRow({
      weightPerMeter,
      weightPerPiece: round(weightPerMeter * pieceLengthM, 3),
      pieceLengthM,
    });
  }

  if (!resolved || resolved.source === "pending") return null;

  if (prefersPieceDisplay(productType)) {
    if (resolved.kgPerPiece != null) {
      return formatWeightDisplay({
        ...resolved,
        displayValue: resolved.kgPerPiece,
        displayUnit: "kg/pcs",
      }).replace("kg/pcs", "kg/支");
    }
    if (resolved.kgPerMeter != null && pieceLengthM != null) {
      return formatWeightDisplay({
        ...resolved,
        kgPerPiece: round(resolved.kgPerMeter * pieceLengthM, 3),
        defaultLengthMeter: pieceLengthM,
        displayValue: round(resolved.kgPerMeter * pieceLengthM, 3),
        displayUnit: "kg/pcs",
      }).replace("kg/pcs", "kg/支");
    }
    return null;
  }

  return formatWeightDisplay(resolved).replace("kg/pcs", "kg/支");
}
