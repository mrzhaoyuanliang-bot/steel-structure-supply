// src/app/(site)/weights/[slug]/WeightCalculatorClient.tsx
"use client";

import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getProductLabel, resolveProductCode } from "@/lib/productCatalog";
import { type WeightResult, resolveSteelWeight } from "@/lib/steelWeight";
import {
  angleSteelRows,
  channelSteelRows,
  hBeamRows,
  iBeamRows,
} from "@/lib/weights/steelSectionFixedTables";

interface WeightConfig {
  type?: string;
  defaults?: {
    L_m?: number;
  };
}

type Props = {
  slug: string;
  configJson: WeightConfig;
  renderAfterSectionCalculator?: ReactNode;
  deferSectionWeightTable?: boolean;
  onAddStat?: (item: {
    productName: string;
    spec: string;
    meterCount?: number | null;
    pieceCount?: number | null;
    weightTon: number;
  }) => void;
};

type SectionTab = "angle" | "channel" | "i" | "h";
type ConversionSource = "quantity" | "ton" | null;

type SectionDisplayRow = {
  spec: string;
  weightPerPieceKg: number | null;
};

type SectionConfig = {
  label: string;
  productType: string;
  defaultLengthMeter: number;
  placeholder: string;
};

type SectionProductOption = {
  label: string;
  productType: string;
};

type ConversionInputs = {
  quantity: string;
  ton: string;
  source: ConversionSource;
};

const SECTION_CONFIG: Record<SectionTab, SectionConfig> = {
  angle: {
    label: "角钢",
    productType: "angle_steel",
    defaultLengthMeter: 6,
    placeholder: "选择角钢型号",
  },
  channel: {
    label: "槽钢",
    productType: "u_steel",
    defaultLengthMeter: 6,
    placeholder: "选择槽钢型号",
  },
  i: {
    label: "工字钢",
    productType: "i_beam",
    defaultLengthMeter: 6,
    placeholder: "选择工字钢型号",
  },
  h: {
    label: "H 型钢",
    productType: "h_steel",
    defaultLengthMeter: 12,
    placeholder: "选择 H 型钢型号",
  },
};

const SECTION_PRODUCT_OPTIONS: Partial<Record<SectionTab, SectionProductOption[]>> = {
  angle: [
    { label: "角钢", productType: "angle_steel" },
    { label: "镀锌角钢", productType: "angle_steel_gi" },
  ],
  channel: [
    { label: "槽钢", productType: "u_steel" },
    { label: "镀锌槽钢", productType: "u_steel_gi" },
  ],
  i: [
    { label: "工字钢", productType: "i_beam" },
    { label: "镀锌工字钢", productType: "i_beam_gi" },
  ],
};

function getSectionOptions(tab: SectionTab): SectionProductOption[] {
  return SECTION_PRODUCT_OPTIONS[tab] || [SECTION_CONFIG[tab]];
}

function getSectionProductType(tab: SectionTab, productType?: string | null) {
  const options = getSectionOptions(tab);
  return options.some((option) => option.productType === productType)
    ? String(productType)
    : SECTION_CONFIG[tab].productType;
}

function getSectionProductLabel(tab: SectionTab, productType: string) {
  return (
    getSectionOptions(tab).find((option) => option.productType === productType)?.label ||
    SECTION_CONFIG[tab].label
  );
}

function toNum(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toPositiveNumber(value: string) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function formatConversionValue(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "";
  return value.toFixed(2);
}

function normalizeSectionSpec(input: string) {
  return String(input || "")
    .trim()
    .replace(/[＃]/g, "#")
    .replace(/[×xX]/g, "*")
    .replace(/#\*/g, "#")
    .replace(/\s+/g, "");
}

function FieldLabel({ title, tip }: { title: string; tip?: string }) {
  return (
    <div className="text-xs font-bold text-gray-700">
      {title}
      {tip ? <span className="text-[11px] text-gray-400 font-normal ml-2">{tip}</span> : null}
    </div>
  );
}

function buildFixedSectionRows(tab: SectionTab): SectionDisplayRow[] {
  const source =
    tab === "angle"
      ? angleSteelRows
      : tab === "channel"
        ? channelSteelRows
        : tab === "i"
          ? iBeamRows
          : hBeamRows;

  return source.map((row) => ({
    spec: row.spec,
    weightPerPieceKg: row.weightPerPiece,
  }));
}

export default function WeightCalculatorClient({
  slug,
  configJson,
  renderAfterSectionCalculator,
  deferSectionWeightTable = false,
  onAddStat,
}: Props) {
  const searchParams = useSearchParams();
  const type = String(configJson?.type || "").trim();
  const isSection = type === "section_table";
  const rawQuerySpec = String(searchParams.get("spec") || searchParams.get("q") || "").trim();
  const querySpec = isSection ? normalizeSectionSpec(rawQuerySpec) : rawQuerySpec;
  const queryLen = String(searchParams.get("len") || "").trim();
  const queryKind = String(searchParams.get("kind") || "").trim();
  const queryProductType = resolveProductCode(
    searchParams.get("productType") || searchParams.get("code")
  );

  // 通用输入
  const [W, setW] = useState(""); // mm
  const [T, setT] = useState(""); // mm
  const [D, setD] = useState(""); // mm
  const [A, setA] = useState(""); // mm
  const [B, setB] = useState(""); // mm
  const [L, setL] = useState("6"); // m
  const [stripWidth, setStripWidth] = useState(""); // mm
  const [model, setModel] = useState("");

  // 型钢理论表查询
  const [q, setQ] = useState("");
  const [sectionProductType, setSectionProductType] = useState("");
  const [sectionTab, setSectionTab] = useState<SectionTab>("angle");
  const [sectionSelectedProductType, setSectionSelectedProductType] = useState(
    SECTION_CONFIG.angle.productType
  );
  const [sectionSpec, setSectionSpec] = useState("");
  const [sectionLength, setSectionLength] = useState("6");
  const [sectionConversionInputs, setSectionConversionInputs] = useState<ConversionInputs>({
    quantity: "",
    ton: "",
    source: null,
  });
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);
  const [sectionTableRowsMap, setSectionTableRowsMap] = useState<
    Record<SectionTab, SectionDisplayRow[]>
  >({
    angle: [],
    channel: [],
    i: [],
    h: [],
  });
  const [sectionTableLoaded, setSectionTableLoaded] = useState<Record<SectionTab, boolean>>({
    angle: false,
    channel: false,
    i: false,
    h: false,
  });
  const [sectionTableLoading, setSectionTableLoading] = useState<Record<SectionTab, boolean>>({
    angle: false,
    channel: false,
    i: false,
    h: false,
  });

  // 默认长度（如果 config 给了）
  useEffect(() => {
    const d = toNum(configJson?.defaults?.L_m, 0);
    if (d > 0) setL(String(d));
    else setL("6");
  }, [slug, configJson]);

  useEffect(() => {
    const normalizedSpec = querySpec.replace(/[×xX]/g, "*");
    const numbers = (normalizedSpec.match(/\d+(?:\.\d+)?/g) || []).map(Number);

    if (type === "strip") {
      setW(numbers[0] ? String(numbers[0]) : "");
      setT(numbers[1] ? String(numbers[1]) : "");
      return;
    }

    if (type === "round_pipe") {
      setD(numbers[0] ? String(numbers[0]) : "");
      setT(numbers[1] ? String(numbers[1]) : "");
      if (queryLen) setL(queryLen);
      return;
    }

    if (type === "square_tube") {
      setA(numbers[0] ? String(numbers[0]) : "");
      setT(numbers[2] ? String(numbers[2]) : numbers[1] ? String(numbers[1]) : "");
      if (queryLen) setL(queryLen);
      return;
    }

    if (type === "rect_tube") {
      setA(numbers[0] ? String(numbers[0]) : "");
      setB(numbers[1] ? String(numbers[1]) : "");
      setT(numbers[2] ? String(numbers[2]) : "");
      if (queryLen) setL(queryLen);
      return;
    }

    if (type === "cz_purlin") {
      const parts = normalizedSpec.split("*").filter(Boolean);
      if (parts.length >= 2) {
        setModel(parts.slice(0, -1).join("*"));
        setT(parts[parts.length - 1] || "");
      }
      return;
    }

    if (isSection) {
      setQ(querySpec);
      setSectionProductType(queryProductType || "");

      const tab =
        queryKind === "channel" ||
        queryProductType === "u_steel" ||
        queryProductType === "u_steel_gi"
          ? "channel"
          : queryKind === "i" ||
              queryProductType === "i_beam" ||
              queryProductType === "i_beam_gi" ||
              queryProductType === "i_steel" ||
              queryProductType === "i_steel_gi"
            ? "i"
            : queryKind === "h" || queryProductType === "h_steel" || queryProductType === "h_beam"
              ? "h"
              : "angle";
      const productType = getSectionProductType(tab, queryProductType);
      setSectionTab(tab);
      setSectionProductType(productType);
      setSectionSelectedProductType(productType);
      setSectionSpec(querySpec);
      setSectionLength(queryLen || String(SECTION_CONFIG[tab].defaultLengthMeter));
    }
  }, [isSection, queryKind, queryLen, queryProductType, querySpec, type]);

  const result = useMemo(() => {
    if (!type) return null;

    if (type === "strip") {
      return resolveSteelWeight({
        productType: "strip_hot",
        dimensions: { widthMm: toNum(W, 0), thicknessMm: toNum(T, 0) },
      });
    }

    if (type === "round_pipe") {
      return resolveSteelWeight({
        productType: "pipe_gi",
        dimensions: { outerDiameterMm: toNum(D, 0), thicknessMm: toNum(T, 0) },
        lengthMeter: toNum(L, 6),
      });
    }

    if (type === "square_tube") {
      return resolveSteelWeight({
        productType: "square_rect_pipe",
        dimensions: { sideAMm: toNum(A, 0), sideBMm: toNum(A, 0), thicknessMm: toNum(T, 0) },
        lengthMeter: toNum(L, 6),
      });
    }

    if (type === "rect_tube") {
      return resolveSteelWeight({
        productType: "square_rect_pipe",
        dimensions: { sideAMm: toNum(A, 0), sideBMm: toNum(B, 0), thicknessMm: toNum(T, 0) },
        lengthMeter: toNum(L, 6),
      });
    }

    if (type === "cz_purlin") {
      const sw = toNum(stripWidth, 0);
      const thickness = toNum(T, 0);
      if (sw <= 0 || thickness <= 0) return null;
      return resolveSteelWeight({
        productType: "strip_hot",
        dimensions: { widthMm: sw, thicknessMm: thickness },
      });
    }

    return null;
  }, [type, W, T, D, A, B, L, stripWidth]);

  // 型钢查询：输入后 300ms 请求一次
  useEffect(() => {
    if (!isSection) return;

    const keyword = q.trim();
    if (!keyword) {
      setRows([]);
      return;
    }

    const t = setTimeout(async () => {
      try {
        setLoading(true);
        const sp = new URLSearchParams();
        sp.set("q", keyword);
        sp.set("kind", sectionTab);
        if (sectionProductType) sp.set("productType", sectionProductType);
        const resp = await fetch(`/api/public/weights/section-lookup?${sp.toString()}`, {
          cache: "no-store",
        });
        const data = await resp.json();
        setRows(Array.isArray(data?.rows) ? data.rows : []);
      } catch {
        setRows([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(t);
  }, [isSection, q, sectionProductType, sectionTab]);

  useEffect(() => {
    if (!isSection) return;
    if (sectionTableLoaded[sectionTab]) return;

    let cancelled = false;

    const run = async () => {
      try {
        setSectionTableLoading((prev) => ({ ...prev, [sectionTab]: true }));
        const resp = await fetch(`/api/public/weights/section-table?kind=${sectionTab}`, {
          cache: "no-store",
        });
        const data = await resp.json().catch(() => null);
        if (cancelled) return;
        const nextRows = Array.isArray(data?.rows)
          ? data.rows
              .map((row: Record<string, unknown>) => ({
                spec: String(row.spec || "").trim(),
                weightPerPieceKg:
                  row.weightPerPieceKg == null ? null : toNum(row.weightPerPieceKg, 0),
              }))
              .filter((row) => row.spec)
          : [];
        setSectionTableRowsMap((prev) => ({ ...prev, [sectionTab]: nextRows }));
        setSectionTableLoaded((prev) => ({ ...prev, [sectionTab]: true }));
      } catch {
        if (!cancelled) {
          setSectionTableRowsMap((prev) => ({ ...prev, [sectionTab]: [] }));
          setSectionTableLoaded((prev) => ({ ...prev, [sectionTab]: true }));
        }
      } finally {
        if (!cancelled) {
          setSectionTableLoading((prev) => ({ ...prev, [sectionTab]: false }));
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [isSection, sectionTab, sectionTableLoaded]);

  const sectionTableRows = useMemo(() => {
    if (sectionTableRowsMap[sectionTab]?.length) return sectionTableRowsMap[sectionTab];
    return buildFixedSectionRows(sectionTab);
  }, [sectionTableRowsMap, sectionTab]);

  const sectionResult = useMemo<WeightResult | null>(() => {
    if (!isSection || !sectionSpec.trim()) return null;
    return resolveSteelWeight({
      productType: sectionSelectedProductType,
      spec: sectionSpec,
      lengthMeter: toPositiveNumber(sectionLength) ?? SECTION_CONFIG[sectionTab].defaultLengthMeter,
    });
  }, [isSection, sectionLength, sectionSelectedProductType, sectionSpec, sectionTab]);

  const sectionPieceWeight = sectionResult?.kgPerPiece ?? null;
  const sectionTonOutput =
    sectionPieceWeight != null && sectionPieceWeight > 0 ? 1000 / sectionPieceWeight : null;

  useEffect(() => {
    if (!sectionPieceWeight || !sectionConversionInputs.source) return;

    setSectionConversionInputs((prev) => {
      if (prev.source === "quantity") {
        const quantity = toPositiveNumber(prev.quantity);
        const ton =
          quantity == null ? "" : formatConversionValue((quantity * sectionPieceWeight) / 1000);
        return ton === prev.ton ? prev : { ...prev, ton };
      }

      const ton = toPositiveNumber(prev.ton);
      const quantity = ton == null ? "" : formatConversionValue((ton * 1000) / sectionPieceWeight);
      return quantity === prev.quantity ? prev : { ...prev, quantity };
    });
  }, [sectionConversionInputs.source, sectionPieceWeight]);

  function switchSectionTab(nextTab: SectionTab) {
    setSectionTab(nextTab);
    const productType = getSectionProductType(nextTab);
    setSectionProductType(productType);
    setSectionSelectedProductType(productType);
    setSectionSpec("");
    setSectionLength(String(SECTION_CONFIG[nextTab].defaultLengthMeter));
    setSectionConversionInputs({ quantity: "", ton: "", source: null });
  }

  function updateSectionProduct(nextTab: SectionTab, productType: string) {
    const nextProductType = getSectionProductType(nextTab, productType);
    setSectionTab(nextTab);
    setSectionProductType(nextProductType);
    setSectionSelectedProductType(nextProductType);
    setSectionSpec("");
    setSectionLength(String(SECTION_CONFIG[nextTab].defaultLengthMeter));
    setSectionConversionInputs({ quantity: "", ton: "", source: null });
  }

  function updateSectionSpec(value: string) {
    setSectionSpec(value);
    setSectionConversionInputs({ quantity: "", ton: "", source: null });
  }

  function updateSectionLength(value: string) {
    setSectionLength(value);
    setSectionConversionInputs({ quantity: "", ton: "", source: null });
  }

  function updateSectionQuantity(value: string) {
    const quantity = toPositiveNumber(value);
    const ton =
      quantity != null && sectionPieceWeight != null
        ? formatConversionValue((quantity * sectionPieceWeight) / 1000)
        : "";
    setSectionConversionInputs({ quantity: value, ton, source: "quantity" });
  }

  function updateSectionTon(value: string) {
    const ton = toPositiveNumber(value);
    const quantity =
      ton != null && sectionPieceWeight != null
        ? formatConversionValue((ton * 1000) / sectionPieceWeight)
        : "";
    setSectionConversionInputs({ quantity, ton: value, source: "ton" });
  }

  function addSectionStat() {
    if (!onAddStat || !sectionPieceWeight || !sectionSpec) return;

    const pieceCount = toPositiveNumber(sectionConversionInputs.quantity);
    const weightTon =
      toPositiveNumber(sectionConversionInputs.ton) ??
      (pieceCount != null ? (pieceCount * sectionPieceWeight) / 1000 : null);

    if (pieceCount == null || weightTon == null || weightTon <= 0) return;

    onAddStat({
      productName: getSectionProductLabel(sectionTab, sectionSelectedProductType),
      spec: sectionSpec,
      meterCount: null,
      pieceCount,
      weightTon,
    });
  }

  const headerHint = useMemo(() => {
    if (!type) return "此页面缺少 configJson.type（请检查 weight_formula_page.configJson）";
    if (type === "strip") return "带钢/卷板：输入宽度(mm) 与 厚度(mm)，输出米重 kg/m";
    if (type === "round_pipe") return "圆管：输入外径(mm) 与 壁厚(mm)，默认 6m 输出支重";
    if (type === "square_tube") return "方管：输入边长(mm) 与 壁厚(mm)，默认 6m 输出支重";
    if (type === "rect_tube") return "矩形管：输入长边/短边(mm) 与 壁厚(mm)，默认 6m 输出支重";
    if (type === "cz_purlin") return "C/Z：输入展开宽(mm) 与 厚度(mm)，输出米重 kg/m（理论估算）";
    if (type === "section_table")
      return "型钢规格重量展示表：主表使用固定规格与支重表，切换标签无需等待接口。";
    return "请输入参数进行计算";
  }, [type]);

  return (
    <div>
      <div className="text-xs text-gray-500 mb-4">{headerHint}</div>

      {/* section table */}
      {isSection ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-3">
            <select
              value={
                sectionTab === "angle"
                  ? sectionSelectedProductType
                  : SECTION_CONFIG.angle.productType
              }
              onFocus={() => {
                if (sectionTab !== "angle") switchSectionTab("angle");
              }}
              onChange={(event) => updateSectionProduct("angle", event.target.value)}
              className={`px-4 py-2 rounded-xl border text-sm font-bold transition outline-none ${
                sectionTab === "angle"
                  ? "border-blue-500 bg-blue-50 text-blue-700"
                  : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
              }`}
              aria-label="选择角钢品种"
            >
              {getSectionOptions("angle").map((option) => (
                <option key={option.productType} value={option.productType}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              value={
                sectionTab === "channel"
                  ? sectionSelectedProductType
                  : SECTION_CONFIG.channel.productType
              }
              onFocus={() => {
                if (sectionTab !== "channel") switchSectionTab("channel");
              }}
              onChange={(event) => updateSectionProduct("channel", event.target.value)}
              className={`px-4 py-2 rounded-xl border text-sm font-bold transition outline-none ${
                sectionTab === "channel"
                  ? "border-blue-500 bg-blue-50 text-blue-700"
                  : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
              }`}
              aria-label="选择槽钢品种"
            >
              {getSectionOptions("channel").map((option) => (
                <option key={option.productType} value={option.productType}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              value={sectionTab === "i" ? sectionSelectedProductType : SECTION_CONFIG.i.productType}
              onFocus={() => {
                if (sectionTab !== "i") switchSectionTab("i");
              }}
              onChange={(event) => updateSectionProduct("i", event.target.value)}
              className={`px-4 py-2 rounded-xl border text-sm font-bold transition outline-none ${
                sectionTab === "i"
                  ? "border-blue-500 bg-blue-50 text-blue-700"
                  : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
              }`}
              aria-label="选择工字钢品种"
            >
              {getSectionOptions("i").map((option) => (
                <option key={option.productType} value={option.productType}>
                  {option.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => switchSectionTab("h")}
              className={`px-4 py-2 rounded-xl border text-sm font-bold transition ${
                sectionTab === "h"
                  ? "border-blue-500 bg-blue-50 text-blue-700"
                  : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
              }`}
            >
              H 型钢
            </button>
          </div>

          <div className="rounded-xl border border-gray-100 bg-white px-4 py-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <FieldLabel
                  title={`${getSectionProductLabel(sectionTab, sectionSelectedProductType)}型号`}
                />
                <select
                  value={sectionSpec}
                  onChange={(event) => updateSectionSpec(event.target.value)}
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                >
                  <option value="">
                    选择{getSectionProductLabel(sectionTab, sectionSelectedProductType)}型号
                  </option>
                  {sectionTableRows.map((row) => (
                    <option key={row.spec} value={row.spec}>
                      {row.spec}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel
                  title="长度 (m)"
                  tip={`默认 ${SECTION_CONFIG[sectionTab].defaultLengthMeter}`}
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={sectionLength}
                  onChange={(event) => updateSectionLength(event.target.value)}
                  placeholder={String(SECTION_CONFIG[sectionTab].defaultLengthMeter)}
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
            </div>

            {sectionResult && sectionPieceWeight ? (
              <div className="mt-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
                    <div className="text-sm font-medium text-blue-600 mb-1">支重</div>
                    <div className="text-2xl font-extrabold text-blue-900">
                      {sectionPieceWeight.toFixed(3)} kg/支
                    </div>
                  </div>
                  <div className="rounded-xl border border-green-100 bg-green-50 p-4">
                    <div className="text-sm font-medium text-green-600 mb-1">一吨出多少支</div>
                    <div className="text-2xl font-extrabold text-green-900">
                      {sectionTonOutput != null ? `${sectionTonOutput.toFixed(2)} 支` : "---"}
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel title="支数" />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={sectionConversionInputs.quantity}
                      onChange={(event) => updateSectionQuantity(event.target.value)}
                      placeholder="输入支数"
                      className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                    />
                  </div>
                  <div>
                    <FieldLabel title="吨数" />
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={sectionConversionInputs.ton}
                      onChange={(event) => updateSectionTon(event.target.value)}
                      placeholder="输入吨数"
                      className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                    />
                  </div>
                </div>

                {onAddStat ? (
                  <div className="mt-4 flex justify-end">
                    <button
                      type="button"
                      onClick={addSectionStat}
                      disabled={!sectionConversionInputs.quantity || !sectionPieceWeight}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300"
                    >
                      加入统计
                    </button>
                  </div>
                ) : null}

                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-gray-500">
                  {sectionResult.kgPerMeter != null ? (
                    <span>米重：{sectionResult.kgPerMeter.toFixed(3)} kg/m</span>
                  ) : null}
                  {sectionResult.defaultLengthMeter ? (
                    <span>按 {sectionResult.defaultLengthMeter} 米长度换算支重</span>
                  ) : null}
                  <span>来源：{sectionResult.source}</span>
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-6 text-sm text-gray-500">
                选择型号并填写长度后即可实时计算支重和吨出支数。
                {sectionResult?.source === "pending" && sectionResult.note ? (
                  <span className="ml-2 text-amber-700">{sectionResult.note}</span>
                ) : null}
              </div>
            )}
          </div>

          {deferSectionWeightTable ? renderAfterSectionCalculator : null}

          <div className="rounded-xl border border-gray-100 bg-slate-50/40 p-3">
            <div className="mb-3 text-sm text-gray-600">
              {sectionTab === "angle"
                ? sectionTableRowsMap.angle.length
                  ? "当前角钢表已按最新发布价格表规格去重整理，便于直接查表。"
                  : "当前角钢表优先尝试读取已发布价格表规格；若暂无数据则回退固化表。"
                : sectionTab === "channel"
                  ? sectionTableRowsMap.channel.length
                    ? "当前槽钢表已按最新发布价格表规格去重整理，便于直接查表。"
                    : "当前槽钢表优先尝试读取已发布价格表规格；若暂无数据则回退固化表。"
                  : sectionTab === "i"
                    ? sectionTableRowsMap.i.length
                      ? "当前工字钢表已按最新发布价格表规格去重整理；无理论重量的规格先保留空值。"
                      : "当前工字钢表优先尝试读取已发布价格表规格；若暂无数据则回退固化表。"
                    : sectionTableRowsMap.h.length
                      ? "当前 H 型钢表已按最新发布价格表规格去重整理；无理论重量的规格先保留空值。"
                      : "当前 H 型钢表优先尝试读取已发布价格表规格；若暂无数据则回退固化表。"}
            </div>

            <div className="h-[420px] overflow-auto rounded-xl border border-gray-100 bg-white">
              <table className="w-full border-collapse text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50">
                  <tr>
                    <th className="border-b border-gray-100 px-4 py-3 text-left font-bold text-gray-700">
                      型号/规格
                    </th>
                    <th className="border-b border-gray-100 px-4 py-3 text-right font-bold text-gray-700">
                      支重（kg/支）
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sectionTableLoading[sectionTab] ? (
                    <tr>
                      <td colSpan={2} className="px-4 py-10 text-center text-sm text-gray-500">
                        正在整理规格表…
                      </td>
                    </tr>
                  ) : sectionTableRows.length ? (
                    sectionTableRows.map((row) => (
                      <tr
                        key={`${row.spec}-${row.weightPerPieceKg}`}
                        className="border-b border-gray-50 last:border-b-0"
                      >
                        <td className="px-4 py-3 font-semibold text-gray-900">{row.spec}</td>
                        <td className="px-4 py-3 text-right font-mono text-emerald-700">
                          {row.weightPerPieceKg != null ? row.weightPerPieceKg.toFixed(3) : "—"}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={2} className="px-4 py-10 text-center text-sm text-gray-500">
                        当前品种暂无固定规格支重数据
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-3 text-xs text-gray-500">
              {sectionTableRowsMap[sectionTab]?.length
                ? sectionTab === "angle"
                  ? "数据来源：最新角钢/镀锌角钢发布价格表快照，已按规格去重整理。"
                  : sectionTab === "channel"
                    ? "数据来源：最新槽钢/镀锌槽钢发布价格表快照，已按规格去重整理。"
                    : sectionTab === "i"
                      ? "数据来源：最新工字钢发布价格表快照，已按规格去重整理。"
                      : "数据来源：最新 H 型钢发布价格表快照，已按规格去重整理。"
                : "数据来源：已固化的型钢规格重量表；页面切换标签时不再请求 `/api/public/matrix`。"}
            </div>
          </div>

          {!deferSectionWeightTable ? renderAfterSectionCalculator : null}

          <div className="rounded-xl border border-dashed border-gray-200 bg-white px-4 py-4">
            <FieldLabel title="辅助查询（可选）" tip="例如：10#、12.6#、50*50*5、200*200*8*12" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="输入 #号 或 规格…"
              className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
            />

            <div className="mt-3 rounded-xl border border-gray-100 bg-slate-50/40 p-3">
              {loading ? (
                <div className="text-xs text-gray-500">查询中…</div>
              ) : rows.length ? (
                <div className="space-y-2">
                  {rows.slice(0, 6).map((r: Record<string, unknown>) => (
                    <div
                      key={String(r.id)}
                      className="flex items-center justify-between gap-3 bg-white border border-gray-100 rounded-xl px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-gray-900 truncate">
                          {String(r.spec)}
                          <span className="text-xs font-normal text-gray-400 ml-2">
                            {getProductLabel(
                              String(r.productType || sectionProductType || r.kind || "")
                            ) || "型钢"}
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        {typeof r.kgPerM === "number" ? (
                          <div className="text-sm font-extrabold text-emerald-700">
                            {Number(r.kgPerM).toFixed(3)} kg/m
                          </div>
                        ) : (
                          <div className="text-sm font-extrabold text-amber-700">
                            {String(r.note || "待补充")}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-gray-500">
                  暂无匹配结果。你可以先参考上方理论重量表。
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* calculators */}
      {!isSection ? (
        <div className="space-y-4">
          {type === "strip" ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel title="宽度 W (mm)" />
                <input
                  value={W}
                  onChange={(e) => setW(e.target.value)}
                  placeholder="例如 295"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="厚度 T (mm)" />
                <input
                  value={T}
                  onChange={(e) => setT(e.target.value)}
                  placeholder="例如 2.5"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
            </div>
          ) : null}

          {type === "round_pipe" ? (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <FieldLabel title="外径 D (mm)" />
                <input
                  value={D}
                  onChange={(e) => setD(e.target.value)}
                  placeholder="例如 48"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="壁厚 T (mm)" />
                <input
                  value={T}
                  onChange={(e) => setT(e.target.value)}
                  placeholder="例如 3.5"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="长度 L (m)" tip="默认 6" />
                <input
                  value={L}
                  onChange={(e) => setL(e.target.value)}
                  placeholder="6"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
            </div>
          ) : null}

          {type === "square_tube" ? (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <FieldLabel title="边长 A (mm)" />
                <input
                  value={A}
                  onChange={(e) => setA(e.target.value)}
                  placeholder="例如 50"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="壁厚 T (mm)" />
                <input
                  value={T}
                  onChange={(e) => setT(e.target.value)}
                  placeholder="例如 2.5"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="长度 L (m)" tip="默认 6" />
                <input
                  value={L}
                  onChange={(e) => setL(e.target.value)}
                  placeholder="6"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
            </div>
          ) : null}

          {type === "rect_tube" ? (
            <div className="grid grid-cols-4 gap-3">
              <div>
                <FieldLabel title="长边 A (mm)" />
                <input
                  value={A}
                  onChange={(e) => setA(e.target.value)}
                  placeholder="例如 80"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="短边 B (mm)" />
                <input
                  value={B}
                  onChange={(e) => setB(e.target.value)}
                  placeholder="例如 40"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="壁厚 T (mm)" />
                <input
                  value={T}
                  onChange={(e) => setT(e.target.value)}
                  placeholder="例如 2.5"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="长度 L (m)" tip="默认 6" />
                <input
                  value={L}
                  onChange={(e) => setL(e.target.value)}
                  placeholder="6"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
            </div>
          ) : null}

          {type === "cz_purlin" ? (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <FieldLabel title="型号（可选）" tip="例如 80*40*20" />
                <input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="可不填"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="展开宽 stripWidth (mm)" />
                <input
                  value={stripWidth}
                  onChange={(e) => setStripWidth(e.target.value)}
                  placeholder="例如 215"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="厚度 T (mm)" />
                <input
                  value={T}
                  onChange={(e) => setT(e.target.value)}
                  placeholder="例如 2.5"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>

              {model ? (
                <div className="col-span-3 text-[11px] text-gray-500">
                  当前输入型号：<span className="font-mono text-gray-700">{model}</span>
                  （仅展示，不参与计算）
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Output */}
          <div className="rounded-2xl border border-gray-100 bg-slate-50/40 p-4">
            {result ? (
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-gray-500">结果（理论值）</div>
                  <div className="mt-1 text-2xl font-extrabold text-emerald-700">
                    {result.kgPerPiece != null ? (
                      <>
                        {result.kgPerPiece.toFixed(3)} <span className="text-base">kg/支</span>
                      </>
                    ) : (
                      <>
                        {result.kgPerMeter?.toFixed(3)} <span className="text-base">kg/m</span>
                      </>
                    )}
                  </div>
                  {result.kgPerPiece != null ? (
                    <div className="text-xs text-gray-500 mt-1">
                      米重：
                      <span className="font-mono text-gray-700">
                        {result.kgPerMeter?.toFixed(3)}
                      </span>{" "}
                      kg/m
                    </div>
                  ) : null}
                  {result.source === "pending" && result.note ? (
                    <div className="text-xs text-amber-700 mt-1">{result.note}</div>
                  ) : null}
                </div>

                <div className="text-right text-[11px] text-gray-400 leading-5">
                  <div>密度换算：7.85 g/cm³</div>
                  <div>用于选型/报价沟通</div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-gray-500">请输入完整参数后自动计算</div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
