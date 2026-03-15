// src/app/actions/pricing.ts
"use server";

import { prisma } from "@/lib/prisma";
import { headers } from "next/headers";
import { calculateDistance, estimateFreightPerTon } from "@/lib/logistics";
import { getSpecVariants } from "@/utils/spec-helper";

// =================================================================
// 1. types
// =================================================================

export type SmartPriceResult = {
  price: number; // 展示价格(含税)
  warehouseName: string;
  factory: string;
  distance: number | null;

  // ✅ UI 展示用（材质/规格）
  material?: string;

  // ✅ 是否推荐（当前 always true）
  isRecommended: boolean;

  // ✅ 来源表
  sourceTable: "base" | "profile" | "pipe";

  // ✅ 关键：统一收藏/联动用的“唯一Key”（来自快照/矩阵行）
  key?: string;
};

type Candidate = {
  price: number;
  warehouseName: string;
  factory: string;
  distance: number | null;
  material?: string;
  landedCost: number;
  sourceTable: "base" | "profile" | "pipe";
  key?: string;
};

export interface PriceResult {
  ok: boolean;
  data?: {
    priceTax: number;
    weightPerMeter: number;
    pricePerPiece: number;
    inventory: string;
    warehouseName: string;
    distance: number | null;
    isRecommended: boolean;
  };
  error?: string;
}

// =================================================================
// 2. utils (收敛)
// =================================================================

type AnyRecord = Record<string, unknown>;

const normStr = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
const normLower = (v: unknown) => normStr(v).toLowerCase();

const asRecord = (v: unknown): AnyRecord => (v && typeof v === "object" ? (v as AnyRecord) : {});
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function isSameNum(a: unknown, b: unknown) {
  const nA = Number(a);
  const nB = Number(b);
  if (!Number.isFinite(nA) || !Number.isFinite(nB)) return false;
  return Math.abs(nA - nB) < 0.001;
}

/**
 * 🛠️ 规格解析（带钢/方管等数字规格）
 * 逻辑：最小数=厚度，最大数=宽度/边长/外径
 */
function parseSpecString(spec: string | null) {
  if (!spec) return null;
  const s = spec.toLowerCase().replace(/\s/g, "");
  const numbers = s.match(/[\d.]+/g)?.map(Number);
  if (!numbers || numbers.length < 2) return null;

  const sorted = [...numbers].sort((a, b) => a - b);
  return {
    thickness: sorted[0],
    widthOrSide: sorted[sorted.length - 1],
  };
}

/**
 * ✅ 管材常见写法： "2.5寸*2" / "4分×2.2" / "DN50*3.0"
 * 返回：specPart（左侧） + thicknessNum（右侧）
 */
function parsePipeSpecAndThickness(spec: string | null) {
  if (!spec) return { specPart: "", thicknessNum: null as number | null };
  const raw = normStr(spec);
  if (!raw) return { specPart: "", thicknessNum: null as number | null };

  const parts = raw
    .split(/[*x×]/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const specPart = parts[0] || raw;
  let thicknessNum: number | null = null;

  if (parts.length >= 2) {
    const n = Number(parts[1].replace(/[^\d.]/g, ""));
    if (Number.isFinite(n) && n > 0) thicknessNum = n;
  }

  return { specPart, thicknessNum };
}

function pickPriceTax(hit: unknown): number | null {
  const row = asRecord(hit);
  const candidates = [
    row["priceTax"],
    row["priceTaxIncluded"],
    row["costTaxIncluded"],
    row["taxPrice"],
  ];
  for (const v of candidates) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

function pickInventory(hit: unknown): string {
  const row = asRecord(hit);
  const s = normStr(row["inventory"]);
  return s || "有货";
}

// ✅ 更稳的 IP 获取
function getClientIpFromHeaders(h: Headers | { get(name: string): string | null }): string {
  const raw = h.get("cf-connecting-ip") || h.get("x-real-ip") || h.get("x-forwarded-for") || "";
  let ip = raw.split(",")[0]?.trim() || "127.0.0.1";
  if (ip.startsWith("::ffff:")) ip = ip.replace("::ffff:", "");
  if (ip.includes(":") && !ip.includes(".")) return "127.0.0.1";
  return ip;
}

async function getUserLocation() {
  const h = await headers();
  const ip = getClientIpFromHeaders(h);

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const geoipLite = require("geoip-lite");
    const geo = geoipLite.lookup(ip);
    return geo ? { lat: geo.ll[0], lng: geo.ll[1] } : null;
  } catch {
    return null;
  }
}

// =================================================================
// 3. A: 统一智能报价（详情页“今日指导价”）
//    ✅ 全部走快照
//      - 型钢：steelSnapshot.snapshotJson.rows
//      - 管材：pipeSnapshot.snapshotJson.rows
//      - 基础类：productbaseprice.specJson
// =================================================================

export async function getSmartPrice(
  productType: string,
  targetMaterial?: string | null,
  targetSpec?: string | null
): Promise<SmartPriceResult | null> {
  const userLoc = await getUserLocation();

  const materialToFind = normStr(targetMaterial);
  const specVariants = getSpecVariants(targetSpec);
  const parsedSpec = parseSpecString(targetSpec || "");
  const pipeTarget = parsePipeSpecAndThickness(targetSpec || "");

  const candidates: Candidate[] = [];

  // ------------------------------
  // 1) 型钢
  // ------------------------------
  const isProfile = [
    "angle_steel",
    "angle_steel_gi",
    "u_steel",
    "u_steel_gi",
    "h_steel",
    "i_beam",
    "i_beam_gi",
  ].includes(productType);
  if (isProfile) {
    const snaps = await prisma.steelSnapshot.findMany({
      where: { profileType: productType },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        factory: true,
        warehouseName: true,
        latitude: true,
        longitude: true,
        snapshotJson: true,
      },
    });

    const want = normLower(targetSpec);
    const wantVariants = specVariants.map((s) => normLower(s)).filter(Boolean);

    for (const snap of snaps) {
      const snapRow = asRecord(snap);
      const snapshot = asRecord(snapRow["snapshotJson"]);
      const rows = asArray(snapshot["rows"]).filter(Boolean);
      if (!rows.length) continue;

      let matched = rows;

      if (want || wantVariants.length) {
        const exact = rows.filter((r) => {
          const row = asRecord(r);
          const s = normLower(row["spec"]);
          return (want && s === want) || (s && wantVariants.includes(s));
        });
        const contains = exact.length
          ? []
          : rows.filter((r) => {
              const row = asRecord(r);
              const s = normLower(row["spec"]);
              return want ? s.includes(want) : false;
            });
        matched = exact.length ? exact : contains.length ? contains : [];
      }

      if (materialToFind) {
        const withMat = matched.filter(
          (r) => normStr(asRecord(r)["material"]) === materialToFind
        );
        if (withMat.length) matched = withMat;
      }

      for (const r of matched) {
        const row = asRecord(r);
        const price = pickPriceTax(r);
        if (!price) continue;

        const lat = row["latitude"] ?? snapRow["latitude"] ?? null;
        const lng = row["longitude"] ?? snapRow["longitude"] ?? null;

        let dist: number | null = null;
        let landedCost = price;

        if (userLoc && lat && lng) {
          dist = calculateDistance(Number(lat), Number(lng), userLoc.lat, userLoc.lng);
          landedCost += estimateFreightPerTon(dist);
        }

        const rowKey = normStr(row["key"]) || "";

        candidates.push({
          price,
          warehouseName:
            normStr(row["warehouseName"]) ||
            normStr(snapRow["warehouseName"]) ||
            normStr(snapRow["factory"]) ||
            "默认仓",
          factory: normStr(row["factory"]) || normStr(snapRow["factory"]) || "",
          distance: dist != null ? Math.round(dist) : null,
          material: normStr(row["spec"]) || materialToFind || undefined,
          landedCost,
          sourceTable: "profile",
          // ✅ 关键：把快照行的 key 往外带
          key: rowKey || undefined,
        });
      }
    }
  }

  // ------------------------------
  // 2) 管材
  // ------------------------------
  const isPipe = [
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

  if (!isProfile && isPipe) {
    const snaps = await prisma.pipeSnapshot.findMany({
      where: { productType },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        factory: true,
        warehouseName: true,
        latitude: true,
        longitude: true,
        snapshotJson: true,
      },
    });

    const wantSpec = normLower(pipeTarget.specPart || targetSpec);
    const wantVariants = specVariants.map((s) => normLower(s)).filter(Boolean);
    const wantThk = pipeTarget.thicknessNum;

    for (const snap of snaps) {
      const snapRow = asRecord(snap);
      const snapshot = asRecord(snapRow["snapshotJson"]);
      const rows = asArray(snapshot["rows"]).filter(Boolean);
      if (!rows.length) continue;

      let matched = rows;

      if (wantSpec || wantVariants.length) {
        const exact = rows.filter((r) => {
          const row = asRecord(r);
          const s = normLower(row["spec"]);
          return (wantSpec && s === wantSpec) || (s && wantVariants.includes(s));
        });
        const contains = exact.length
          ? []
          : rows.filter((r) => {
              const row = asRecord(r);
              const s = normLower(row["spec"]);
              return wantSpec ? s.includes(wantSpec) : false;
            });
        matched = exact.length ? exact : contains.length ? contains : [];
      }

      if (wantThk != null) {
        const withThk = matched.filter((r) =>
          isSameNum(asRecord(r)["thickness"], wantThk)
        );
        if (withThk.length) matched = withThk;
      }

      if (materialToFind) {
        const withMat = matched.filter(
          (r) => normStr(asRecord(r)["material"]) === materialToFind
        );
        if (withMat.length) matched = withMat;
      }

      for (const r of matched) {
        const row = asRecord(r);
        const price = pickPriceTax(r);
        if (!price) continue;

        const lat = row["latitude"] ?? snapRow["latitude"] ?? null;
        const lng = row["longitude"] ?? snapRow["longitude"] ?? null;

        let dist: number | null = null;
        let landedCost = price;

        if (userLoc && lat && lng) {
          dist = calculateDistance(Number(lat), Number(lng), userLoc.lat, userLoc.lng);
          landedCost += estimateFreightPerTon(dist);
        }

        const showSpec = normStr(row["spec"]) || pipeTarget.specPart || normStr(targetSpec);
        const showThk =
          row["thickness"] != null
            ? String(row["thickness"])
            : wantThk != null
              ? String(wantThk)
              : "";
        const display = showThk ? `${showSpec}*${showThk}` : showSpec;

        const rowKey = normStr(row["key"]) || "";

        candidates.push({
          price,
          warehouseName:
            normStr(row["warehouseName"]) ||
            normStr(snapRow["warehouseName"]) ||
            normStr(snapRow["factory"]) ||
            "默认仓",
          factory: normStr(row["factory"]) || normStr(snapRow["factory"]) || "",
          distance: dist != null ? Math.round(dist) : null,
          material: display || materialToFind || undefined,
          landedCost,
          sourceTable: "pipe",
          // ✅ 关键：把快照行的 key 往外带
          key: rowKey || undefined,
        });
      }
    }
  }

  // ------------------------------
  // 3) 基础价格类（带钢等）
  // ------------------------------
  if (!isProfile && !isPipe) {
    const bases = await prisma.productbaseprice.findMany({
      where: { productType },
      select: {
        basePrice: true,
        factory: true,
        warehouseName: true,
        latitude: true,
        longitude: true,
        specJson: true,
      },
      take: 80,
    });

    for (const wh of bases) {
      const whRow = asRecord(wh);
      let foundPrice = 0;
      let foundLabel: string | undefined = materialToFind || undefined;
      let foundKey: string | undefined = undefined;

      const specList = asArray(whRow["specJson"]);

      // ① 优先：按 spec（数字宽厚 或 变体字符串）命中
      if (specList.length && (parsedSpec || specVariants.length > 0)) {
        const hit = specList.find((s) => {
          const row = asRecord(s);
          const w = Number(row["width"]);
          const t = Number(row["thickness"]);
          const sStr = String(row["spec"] || "");
          const numMatch =
            !!parsedSpec &&
            isSameNum(w, parsedSpec.widthOrSide) &&
            isSameNum(t, parsedSpec.thickness);
          const strMatch = specVariants.includes(sStr);
          if (!(numMatch || strMatch)) return false;
          if (materialToFind && String(row["material"] || "") !== materialToFind) return false;
          return true;
        });

        if (hit) {
          const hitRow = asRecord(hit);
          const n = Number(hitRow["costTaxIncluded"]);
          if (Number.isFinite(n) && n > 0) {
            foundPrice = n;
            foundLabel =
              String(hitRow["material"] || hitRow["spec"] || "").trim() ||
              materialToFind ||
              undefined;
            // ✅ 基础价 specJson 行也应带 key（你矩阵生成时通常已经有）
            const k = normStr(hitRow["key"]);
            foundKey = k || undefined;
          }
        }
      }

      // ② 再兜底：材质过滤后取最低；没材质就全量最低
      if (!foundPrice && specList.length) {
        const filtered = materialToFind
          ? specList.filter((s) => String(asRecord(s)["material"] || "") === materialToFind)
          : specList;

        const nums = filtered
          .map((s) => Number(asRecord(s)["costTaxIncluded"]))
          .filter((n) => Number.isFinite(n) && n > 0);

        if (nums.length) {
          foundPrice = Math.min(...nums);
          const bestRow = filtered.find(
            (s) => Number(asRecord(s)["costTaxIncluded"]) === foundPrice
          );
          const best = asRecord(bestRow);
          foundLabel =
            String(best["material"] || best["spec"] || "").trim() ||
            materialToFind ||
            undefined;
          const k = normStr(best["key"]);
          foundKey = k || undefined;
        }
      }

      // ③ 最后：basePrice
      if (!foundPrice || foundPrice <= 0) foundPrice = Number(whRow["basePrice"]) || 0;
      if (!foundPrice || foundPrice <= 0) continue;

      let dist: number | null = null;
      let landedCost = foundPrice;

      if (userLoc && whRow["latitude"] && whRow["longitude"]) {
        dist = calculateDistance(
          Number(whRow["latitude"]),
          Number(whRow["longitude"]),
          userLoc.lat,
          userLoc.lng
        );
        landedCost += estimateFreightPerTon(dist);
      }

      candidates.push({
        price: foundPrice,
        warehouseName: String(whRow["warehouseName"] || "") || "默认仓",
        factory: String(whRow["factory"] || ""),
        distance: dist != null ? Math.round(dist) : null,
        material: foundLabel,
        landedCost,
        sourceTable: "base",
        // ✅ 关键：把 specJson 行的 key 往外带（用于收藏联动）
        key: foundKey,
      });
    }
  }

  if (!candidates.length) return null;

  candidates.sort((a, b) => a.landedCost - b.landedCost);

  // ✅ 最终返回也必须带 key
  return { ...candidates[0], isRecommended: true };
}

// =================================================================
// 4. B: 管材计算器（旧接口）—— 统一走 pipeSnapshot
// =================================================================

export async function getAvailableSpecs(productType: string) {
  if (!productType) return [];
  try {
    const snaps = await prisma.pipeSnapshot.findMany({
      where: { productType },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { snapshotJson: true },
    });

    const rows = snaps.flatMap((s) => {
      const snapRow = asRecord(s);
      const snapshot = asRecord(snapRow["snapshotJson"]);
      return asArray(snapshot["rows"]);
    });
    const set = new Set<string>();
    for (const r of rows) {
      const row = asRecord(r);
      const s = normStr(row["spec"]);
      if (s) set.add(s);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
  } catch {
    return [];
  }
}

export async function getAvailableThickness(productType: string, spec: string) {
  try {
    const snaps = await prisma.pipeSnapshot.findMany({
      where: { productType },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { snapshotJson: true },
    });

    const rows = snaps.flatMap((s) => {
      const snapRow = asRecord(s);
      const snapshot = asRecord(snapRow["snapshotJson"]);
      return asArray(snapshot["rows"]);
    });
    const want = normLower(spec);

    const nums = rows
      .filter((r) => normLower(asRecord(r)["spec"]) === want)
      .map((r) => Number(asRecord(r)["thickness"]))
      .filter((n) => Number.isFinite(n));

    nums.sort((a, b) => a - b);
    return Array.from(new Set(nums));
  } catch {
    return [];
  }
}

export async function calculatePrice(
  productType: string,
  spec: string,
  thickness: number
): Promise<PriceResult> {
  try {
    const userLoc = await getUserLocation();

    const snaps = await prisma.pipeSnapshot.findMany({
      where: { productType },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        factory: true,
        warehouseName: true,
        latitude: true,
        longitude: true,
        snapshotJson: true,
      },
    });

    const wantSpec = normLower(spec);
    const wantThk = Number(thickness);
    const candidates: Array<{
      priceTax: number;
      weightPerMeter: number;
      inventory: string;
      warehouseName: string;
      factory: string;
      distance: number | null;
      landedCost: number;
    }> = [];

    for (const snap of snaps) {
      const snapRow = asRecord(snap);
      const snapshot = asRecord(snapRow["snapshotJson"]);
      const rows = asArray(snapshot["rows"]);
      const hits = rows.filter(
        (r) =>
          normLower(asRecord(r)["spec"]) === wantSpec &&
          isSameNum(asRecord(r)["thickness"], wantThk)
      );

      for (const r of hits) {
        const row = asRecord(r);
        const priceTax = pickPriceTax(r);
        if (!priceTax) continue;

        const lat = row["latitude"] ?? snapRow["latitude"] ?? null;
        const lng = row["longitude"] ?? snapRow["longitude"] ?? null;

        let dist: number | null = null;
        let freight = 0;

        if (userLoc && lat && lng) {
          dist = calculateDistance(Number(lat), Number(lng), userLoc.lat, userLoc.lng);
          freight = estimateFreightPerTon(dist);
        }

        candidates.push({
          priceTax,
          weightPerMeter: Number(row["weightPerMeter"] || 0) || 0,
          inventory: pickInventory(r),
          warehouseName:
            normStr(row["warehouseName"]) ||
            normStr(snapRow["warehouseName"]) ||
            normStr(snapRow["factory"]) ||
            "默认仓",
          factory: normStr(row["factory"]) || normStr(snapRow["factory"]) || "",
          distance: dist != null ? Math.round(dist) : null,
          landedCost: priceTax + freight,
        });
      }
    }

    if (!candidates.length) return { ok: false, error: "暂无该规格报价" };

    candidates.sort((a, b) => a.landedCost - b.landedCost);
    const best = candidates[0];

    const weight = Number(best.weightPerMeter || 0);
    const piecePrice = weight > 0 ? weight * 6 * (best.priceTax / 1000) : 0;

    return {
      ok: true,
      data: {
        priceTax: best.priceTax,
        weightPerMeter: weight,
        pricePerPiece: parseFloat(piecePrice.toFixed(2)),
        inventory: best.inventory || "有货",
        warehouseName: best.warehouseName || best.factory || "默认仓",
        distance: best.distance,
        isRecommended: true,
      },
    };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "系统繁忙" };
  }
}
