// src/components/market/SxtIndexPanel.tsx
"use client";

export type SxtIndexPoint = { label?: string; value: number };
export type SubIndex = { name: string; pct: number };

export type SxtIndexData = {
  title: string;
  startDate: string;
  value: number;
  changePct: number;
  series7d: SxtIndexPoint[];
  subIndexes?: SubIndex[];
  sourceText?: string;
};

type SxtIndexPanelProps = {
  data: SxtIndexData;
  compact?: boolean;
};

function formatDateLabel(value?: string) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return value || "—";

  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) return value || "—";
  return `${year}/${month}/${day}`;
}

function PctPill({ pct }: { pct: number }) {
  const sign = pct >= 0 ? "+" : "";
  const text = `${sign}${pct.toFixed(1)}%`;

  const cls =
    pct > 0
      ? "bg-rose-50 text-rose-700 border-rose-200"
      : pct < 0
        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
        : "bg-gray-50 text-gray-700 border-gray-200";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-sm font-extrabold ${cls}`}
    >
      {text}
    </span>
  );
}

function Sparkline({ points, height = 72 }: { points: number[]; height?: number }) {
  if (!points?.length) return null;

  const w = 320;
  const pad = 8;

  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = Math.max(1e-6, max - min);

  const xs = points.map((_, i) => pad + (i * (w - pad * 2)) / Math.max(1, points.length - 1));
  const ys = points.map((v) => {
    const t = (v - min) / span;
    return pad + (1 - t) * (height - pad * 2);
  });

  const d = xs
    .map((x, i) => `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${ys[i].toFixed(1)}`)
    .join(" ");

  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="w-full h-[72px]">
      <path
        d={`M ${pad} ${height / 2} L ${w - pad} ${height / 2}`}
        stroke="rgba(0,0,0,0.06)"
        strokeWidth="1"
        fill="none"
      />
      <path
        d={d}
        stroke="rgb(17,24,39)"
        strokeWidth="2.5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function SxtIndexPanel({ data, compact = false }: SxtIndexPanelProps) {
  const series = data.series7d || [];
  const points = series.map((p) => p.value);

  const leftLabel = series.length ? series[0]?.label || "" : "";
  const rightLabel = series.length ? series[series.length - 1]?.label || "" : "";
  const startDateLabel = formatDateLabel(data.startDate);

  return (
    <div className="flex flex-col min-h-0">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-extrabold text-gray-900">{data.title}</div>
          <div className="mt-1 text-xs text-gray-500">基准日：{startDateLabel}</div>
        </div>
        <div className="text-xs text-gray-400 whitespace-nowrap">最新</div>
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <div className="text-xs text-gray-500">指数点位</div>
          <div
            className={`mt-1 font-black text-gray-900 leading-none ${
              compact ? "text-3xl md:text-4xl" : "text-4xl md:text-5xl"
            }`}
          >
            {data.value.toFixed(1)}
          </div>
        </div>
        <PctPill pct={data.changePct} />
      </div>

      <div className={`mt-3 rounded-2xl bg-gray-50 px-4 ${compact ? "py-3" : "py-4"}`}>
        <div className="text-xs font-bold text-gray-600">近 7 日趋势</div>
        <div className="mt-2">
          {points.length ? (
            <Sparkline points={points} height={compact ? 72 : 96} />
          ) : (
            <div className="py-6 text-sm text-gray-400">暂无近 7 日指数曲线</div>
          )}
        </div>
        {points.length ? (
          <div className="mt-2 flex items-center justify-between text-xs text-gray-400">
            <span>{leftLabel}</span>
            <span>{rightLabel}</span>
          </div>
        ) : null}
      </div>

      {data.subIndexes?.length ? (
        <div className="mt-3">
          <div className="text-xs font-bold text-gray-600">分项涨跌</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {data.subIndexes.map((s) => (
              <span
                key={s.name}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12px] font-bold ${
                  s.pct >= 0
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                }`}
              >
                <span className="font-extrabold">{s.name}</span>
                <span>
                  {s.pct >= 0 ? "+" : ""}
                  {s.pct.toFixed(1)}%
                </span>
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {data.sourceText ? (
        <div className="mt-3 text-[11px] text-gray-400 leading-relaxed">{data.sourceText}</div>
      ) : null}
    </div>
  );
}
