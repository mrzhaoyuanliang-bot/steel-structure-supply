// src/components/price/PriceCalculator.tsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getAvailableSpecs, getAvailableThickness, calculatePrice } from "@/app/actions/pricing";
import { formatWeightDisplayFromRow } from "@/lib/steelWeight";

function uniqSortStrings(list: unknown[]): string[] {
  const arr = (list || []).map((x) => String(x ?? "").trim()).filter(Boolean);
  return Array.from(new Set(arr)).sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
}

function uniqSortNumbersAsStrings(list: unknown[]): string[] {
  // 厚度统一用 string 保存，避免 select value 对不上
  const arr = (list || []).map((x) => String(x ?? "").trim()).filter(Boolean);

  const uniq = Array.from(new Set(arr));
  // 按数值排序（能处理 "2" "2.0" "10"）
  uniq.sort((a, b) => (Number(a) || 0) - (Number(b) || 0));
  return uniq;
}

function show(v: unknown) {
  if (v === null || v === undefined || v === "") return "-";
  return String(v);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export default function PriceCalculator({ productType }: { productType: string }) {
  const [specs, setSpecs] = useState<string[]>([]);
  const [thicknesses, setThicknesses] = useState<string[]>([]);

  const [selectedSpec, setSelectedSpec] = useState<string>("");
  const [selectedThickness, setSelectedThickness] = useState<string>("");

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // ✅ 防止旧请求覆盖新请求
  const specsReqId = useRef(0);
  const thickReqId = useRef(0);

  // 1) 加载可选 spec（string）
  useEffect(() => {
    let alive = true;
    const rid = ++specsReqId.current;

    async function loadSpecs() {
      setErr(null);
      setResult(null);

      setSelectedSpec("");
      setSelectedThickness("");
      setThicknesses([]);

      if (!productType) {
        setSpecs([]);
        return;
      }

      try {
        const list = await getAvailableSpecs(productType);
        if (!alive) return;
        if (rid !== specsReqId.current) return; // ✅ 旧请求丢弃

        setSpecs(uniqSortStrings(list as unknown[]));
      } catch (e: unknown) {
        if (!alive) return;
        if (rid !== specsReqId.current) return;
        setSpecs([]);
        setErr(e instanceof Error ? e.message : "加载规格失败");
      }
    }

    loadSpecs();

    return () => {
      alive = false;
    };
  }, [productType]);

  // 2) spec 改变 -> 加载厚度（仍然用 string 保存）
  useEffect(() => {
    let alive = true;
    const rid = ++thickReqId.current;

    async function loadThicks() {
      setErr(null);
      setResult(null);
      setSelectedThickness("");
      setThicknesses([]);

      if (!productType || !selectedSpec) return;

      try {
        const list = await getAvailableThickness(productType, selectedSpec);
        if (!alive) return;
        if (rid !== thickReqId.current) return;

        setThicknesses(uniqSortNumbersAsStrings(list as unknown[]));
      } catch (e: unknown) {
        if (!alive) return;
        if (rid !== thickReqId.current) return;
        setThicknesses([]);
        setErr(e instanceof Error ? e.message : "加载厚度失败");
      }
    }

    loadThicks();

    return () => {
      alive = false;
    };
  }, [productType, selectedSpec]);

  const canCalc = useMemo(() => {
    if (!productType || !selectedSpec || !selectedThickness) return false;
    const n = Number(selectedThickness);
    return Number.isFinite(n) && n > 0;
  }, [productType, selectedSpec, selectedThickness]);

  async function onCalc() {
    if (!canCalc) return;

    setLoading(true);
    setErr(null);
    setResult(null);

    try {
      const thickNum = Number(selectedThickness);
      const res = await calculatePrice(productType, selectedSpec, thickNum);
      const record: Record<string, unknown> = isRecord(res) ? res : {};
      setResult(record);

      const ok = record.ok === true;
      if (!ok) {
        setErr(typeof record.error === "string" ? record.error : "暂无报价");
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "计算失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full rounded-2xl border border-gray-200 bg-white p-4">
      <div className="text-sm font-semibold mb-3">管材计算器</div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* 规格 */}
        <div>
          <div className="text-xs text-gray-500 mb-1">规格</div>
          <select
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
            value={selectedSpec}
            onChange={(e) => setSelectedSpec(e.target.value)}
          >
            <option value="">{specs.length ? "请选择规格" : "暂无规格"}</option>
            {specs.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {/* 厚度 */}
        <div>
          <div className="text-xs text-gray-500 mb-1">厚度</div>
          <select
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
            value={selectedThickness}
            onChange={(e) => setSelectedThickness(e.target.value)}
            disabled={!selectedSpec}
          >
            <option value="">
              {!selectedSpec ? "先选择规格" : thicknesses.length ? "请选择厚度" : "暂无厚度"}
            </option>
            {thicknesses.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        {/* 按钮 */}
        <div className="flex items-end">
          <button
            onClick={onCalc}
            disabled={!canCalc || loading}
            className="w-full rounded-lg bg-blue-600 text-white px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            {loading ? "计算中..." : "计算报价"}
          </button>
        </div>
      </div>

      {/* 错误 */}
      {err && <div className="mt-3 text-xs text-red-600">{err}</div>}

      {/* 结果 */}
      {result?.ok && result?.data && (
        <div className="mt-4 rounded-xl bg-gray-50 border border-gray-200 p-3 text-sm">
          {(() => {
            const data = result.data as Record<string, unknown>;
            const weightText =
              formatWeightDisplayFromRow({
                weightPerMeter: Number(data.weightPerMeter),
                weightPerPiece: Number(data.weightPerPiece),
                pieceLengthM: Number(data.pieceLengthM),
              }) || "-";
            return (
              <>
                <div className="font-semibold mb-2">推荐报价</div>
                <div className="grid grid-cols-2 gap-2 text-xs text-gray-700">
                  <div>
                    含税价：{show((result.data as Record<string, unknown>).priceTax)}
                  </div>
                  <div>理论重量：{weightText}</div>
                  <div>
                    每支价：{show((result.data as Record<string, unknown>).pricePerPiece)}
                  </div>
                  <div>库存：{show((result.data as Record<string, unknown>).inventory)}</div>
                  <div>仓库：{show((result.data as Record<string, unknown>).warehouseName)}</div>
                  <div>距离：{show((result.data as Record<string, unknown>).distance)} km</div>
                </div>
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
}
