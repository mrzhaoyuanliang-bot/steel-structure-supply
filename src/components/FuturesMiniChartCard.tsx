// src/components/FuturesMiniChartCard.tsx
"use client";

import { useEffect, useMemo, useState } from "react";

type Point = { date: string; value: number };

export default function FuturesMiniChartCard({
  title,
  symbol,
  symbols,
  subtitle,
  limit = 90,
}: {
  title: string;
  symbol?: string;
  symbols?: string[];
  subtitle?: string;
  limit?: number;
}) {
  const [loading, setLoading] = useState(true);
  const [points, setPoints] = useState<Point[]>([]);
  const [err, setErr] = useState<string>("");

  const mode = useMemo(() => {
    if (symbols && symbols.length >= 2) return "blackchain";
    return "single";
  }, [symbols]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setErr("");

    const run = async () => {
      try {
        const url =
          mode === "blackchain"
            ? `/api/futures/blackchain?limit=${limit}`
            : `/api/futures/blackchain?limit=${limit}`; // 单品你要的话我再补 /api/futures/kline，这里先不影响黑链

        const res = await fetch(url, { cache: "no-store" });
        const json = await res.json();

        if (!alive) return;

        if (!json?.ok || !Array.isArray(json?.points)) {
          setPoints([]);
          setErr(json?.reason || "no_data");
          return;
        }

        setPoints(json.points);
      } catch (e: unknown) {
        if (!alive) return;
        setPoints([]);
        setErr(e instanceof Error ? e.message : String(e));
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    };

    run();
    return () => {
      alive = false;
    };
  }, [mode, limit]);

  const { last, chgPct } = useMemo(() => {
    if (!points || points.length < 2)
      return { last: null as number | null, chgPct: null as number | null };
    const a = points[points.length - 2].value;
    const b = points[points.length - 1].value;
    const pct = a ? ((b - a) / a) * 100 : 0;
    return { last: b, chgPct: Number(pct.toFixed(2)) };
  }, [points]);

  const pathD = useMemo(() => {
    if (!points || points.length < 2) return "";
    const w = 120;
    const h = 34;
    const pad = 3;

    const vals = points.map((p) => p.value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(max - min, 1e-6);

    const toX = (i: number) => (i / (points.length - 1)) * (w - pad * 2) + pad;
    const toY = (v: number) => {
      const t = (v - min) / span;
      return h - (t * (h - pad * 2) + pad);
    };

    let d = `M ${toX(0).toFixed(2)} ${toY(points[0].value).toFixed(2)}`;
    for (let i = 1; i < points.length; i++) {
      d += ` L ${toX(i).toFixed(2)} ${toY(points[i].value).toFixed(2)}`;
    }
    return d;
  }, [points]);

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-extrabold text-gray-900">{title}</div>
          <div className="mt-1 text-xs text-gray-500">
            {subtitle || (mode === "blackchain" ? "螺纹 + 热卷 + 铁矿（合成）" : symbol || "")}
          </div>
        </div>

        <div className="text-right">
          <div className="text-sm font-extrabold text-gray-900">
            {last == null ? "—" : last.toFixed(2)}
          </div>
          <div className="mt-1 text-xs text-gray-500">
            {chgPct == null ? "—" : `${chgPct > 0 ? "+" : ""}${chgPct}%`}
          </div>
        </div>
      </div>

      <div className="mt-3 rounded-xl border border-gray-100 bg-gray-50 px-3 py-3">
        {loading ? (
          <div className="text-xs text-gray-500">数据加载中…</div>
        ) : points.length < 2 ? (
          <div className="text-xs text-gray-500">暂无数据{err ? `（${err}）` : ""}</div>
        ) : (
          <svg viewBox="0 0 120 34" className="w-full h-[38px]">
            <path
              d={pathD}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="text-gray-700"
            />
          </svg>
        )}
      </div>
    </div>
  );
}
