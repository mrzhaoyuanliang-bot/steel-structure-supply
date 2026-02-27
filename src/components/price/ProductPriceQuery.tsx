// src/components/price/ProductPriceQuery.tsx
"use client";

import { useEffect, useMemo, useState } from "react";

type UnifiedPriceRow = {
  key?: string | null;
  warehouseName?: string | null;
  factory?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  spec?: string | null;
  thickness?: string | number | null;
  material?: string | null;
  priceTax?: number | null;
  priceNet?: number | null;
  updatedAt?: string | null;
};

type PickPayload = {
  spec: string | null;
  thickness: string | null;
  material: string | null;
  warehouseName: string | null;
  latitude: number | null;
  longitude: number | null;
  priceTax: number | null;
  priceNet: number | null;
  updatedAt: string | null;
  key: string | null;
};

type RowRecord = Record<string, unknown>;

function toRecord(value: unknown): RowRecord | null {
  return value && typeof value === "object" ? (value as RowRecord) : null;
}

function normSpecSep(s: unknown) {
  return String(s ?? "")
    .trim()
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "");
}

/** 从规格字符串中拆出：宽度Key + 厚度 */
function splitWidthThickness(specRaw: string): {
  widthKey: string | null;
  thickness: string | null;
} {
  const raw = normSpecSep(specRaw);
  if (!raw) return { widthKey: null, thickness: null };

  const parts = raw.split("*").filter(Boolean);
  if (parts.length < 2) return { widthKey: raw, thickness: null };

  const last = parts[parts.length - 1];
  const m = String(last).match(/([0-9]+(?:\.[0-9]+)?)/);
  const thickness = m?.[1] ? String(m[1]) : null;

  const widthKey = parts.slice(0, -1).join("*") || null;
  return { widthKey, thickness };
}

/** 轻量 variants：把原 spec + 归一化后的 spec 都放进来去重 */
function buildSpecVariants(spec?: string | null): string[] {
  const s = String(spec ?? "").trim();
  if (!s) return [];
  const a = s;
  const b = normSpecSep(s);
  const set = new Set<string>([a, b]);
  return Array.from(set).filter(Boolean);
}

async function apiPublicBestPrice(payload: {
  productType: string;
  spec?: string | null;
  thickness?: string | number | null;
  material?: string | null;
  canSeeNet?: boolean;
}) {
  try {
    const res = await fetch("/api/public/product-price", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
    const json = await res.json().catch(() => null);
    if (!json?.ok)
      return { ok: false, data: null as unknown, error: json?.error || json?.message || "未命中" };
    return { ok: true, data: (json.data as UnifiedPriceRow) || null };
  } catch (e: unknown) {
    return { ok: false, data: null as unknown, error: e instanceof Error ? e.message : "请求失败" };
  }
}

export default function ProductPriceQuery({
  productType,
  publishedSpec,
  defaultMaterial,
  canSeeNet,
  onPick,
}: {
  productType: string;
  publishedSpec: string | null;
  defaultMaterial: string | null;
  canSeeNet: boolean;
  onPick: (p: PickPayload) => void;
}) {
  const variants = useMemo(() => buildSpecVariants(publishedSpec), [publishedSpec]);

  // 从 variants 里提取所有 widthKey / thickness 组合
  const matrix = useMemo(() => {
    const map = new Map<string, Set<string>>(); // widthKey -> thickness set
    for (const v of variants) {
      const { widthKey, thickness } = splitWidthThickness(v);
      if (!widthKey || !thickness) continue;
      if (!map.has(widthKey)) map.set(widthKey, new Set());
      map.get(widthKey)!.add(thickness);
    }
    // fallback：如果 spec 没拆出来（极少），就提供一个“默认规格”
    if (map.size === 0 && publishedSpec) {
      const { widthKey, thickness } = splitWidthThickness(publishedSpec);
      if (widthKey && thickness) {
        map.set(widthKey, new Set([thickness]));
      }
    }
    return map;
  }, [variants, publishedSpec]);

  const widthOptions = useMemo(() => Array.from(matrix.keys()), [matrix]);

  const [widthKey, setWidthKey] = useState<string>(() => widthOptions[0] || "");
  const thicknessOptions = useMemo(() => {
    const set = matrix.get(widthKey);
    return set ? Array.from(set).sort((a, b) => Number(a) - Number(b)) : [];
  }, [matrix, widthKey]);

  const [thickness, setThickness] = useState<string>(() => thicknessOptions[0] || "");
  const [material, setMaterial] = useState<string>(() => (defaultMaterial || "").trim());

  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // width 切换时刷新 thickness 默认值
  useEffect(() => {
    const list = thicknessOptions;
    if (!list.length) return;
    if (!list.includes(thickness)) setThickness(list[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [widthKey, thicknessOptions.join("|")]);

  const querySpec = useMemo(() => {
    const w = String(widthKey || "").trim();
    const t = String(thickness || "").trim();
    if (!w || !t) return null;
    return `${w}*${t}`; // ✅ 关键：这会生成你原格式：355*2.5 / 6分*2.5 / 40*80*2.5 / 80*40*20*2.5
  }, [widthKey, thickness]);

  const runQuery = async () => {
    if (!productType || !querySpec || !thickness) {
      setErr("请选择宽度与厚度");
      return;
    }
    setLoading(true);
    setErr(null);

    const res = await apiPublicBestPrice({
      productType,
      spec: querySpec,
      thickness,
      material: material || null,
      canSeeNet,
    });

    setLoading(false);

    if (!res.ok || !res.data) {
      setErr(res.error || "未命中报价");
      return;
    }

    const row = res.data;
    const record = toRecord(row) || {};

    onPick({
      spec: (record.spec ?? querySpec) ? String(record.spec ?? querySpec) : null,
      thickness: String(record.thickness ?? thickness ?? "") || null,
      material: (record.material ?? material) ? String(record.material ?? material) : null,
      warehouseName: (record.warehouseName ?? record.factory ?? null) as string | null,
      latitude: (record.latitude ?? null) as number | null,
      longitude: (record.longitude ?? null) as number | null,
      priceTax: (record.priceTax ?? null) as number | null,
      priceNet: (record.priceNet ?? null) as number | null,
      updatedAt: (record.updatedAt ?? null) as string | null,
      key: (record.key ?? null) as string | null,
    });
  };

  // 首次自动查一次（有默认值就查）
  useEffect(() => {
    if (!querySpec || !thickness || !productType) return;
    runQuery();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 lg:p-6">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h3 className="font-bold text-gray-900 text-base">价格查询</h3>
        <button
          onClick={runQuery}
          disabled={loading}
          className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold text-sm disabled:opacity-60"
        >
          {loading ? "查询中…" : "查询价格"}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* 宽度 */}
        <div className="rounded-xl border border-gray-200 bg-gray-50/30 px-4 py-3">
          <div className="text-xs text-gray-500 mb-2">宽度</div>
          <select
            value={widthKey}
            onChange={(e) => setWidthKey(e.target.value)}
            className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm"
          >
            {widthOptions.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </div>

        {/* 厚度 */}
        <div className="rounded-xl border border-gray-200 bg-gray-50/30 px-4 py-3">
          <div className="text-xs text-gray-500 mb-2">厚度</div>
          <select
            value={thickness}
            onChange={(e) => setThickness(e.target.value)}
            className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm"
          >
            {thicknessOptions.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        {/* 材质 */}
        <div className="rounded-xl border border-gray-200 bg-gray-50/30 px-4 py-3">
          <div className="text-xs text-gray-500 mb-2">材质</div>
          <input
            value={material}
            onChange={(e) => setMaterial(e.target.value)}
            placeholder="如 Q195 / Q235 / Q355"
            className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="mt-3 text-xs text-gray-500">
        当前选择：<span className="font-mono text-gray-800">{querySpec || "—"}</span>
      </div>

      {err && (
        <div className="mt-3 text-[12px] text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-4 py-3">
          {err}
        </div>
      )}
    </div>
  );
}
