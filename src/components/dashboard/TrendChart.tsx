// src/components/dashboard/TrendChart.tsx
"use client";

import React from "react";

type TrendPoint = {
  date: string;
  pv?: number;
  favorites?: number;
  consults?: number;
};

type SeriesSpec = {
  key: "pv" | "favorites" | "consults";
  color: string;
  label: string;
};

type TrendChartProps = {
  data: TrendPoint[];
  series: SeriesSpec[];
  height?: number;
};

const TrendChart: React.FC<TrendChartProps> = ({ data, series, height = 180 }) => {
  const width = 600;
  const margin = { left: 40, right: 16, top: 12, bottom: 28 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const getVal = (d: TrendPoint, key: SeriesSpec["key"]) => {
    if (key === "pv") return d.pv ?? 0;
    if (key === "favorites") return d.favorites ?? 0;
    if (key === "consults") return d.consults ?? 0;
    return 0;
  };

  const maxY = series.length
    ? Math.max(...data.map((d) => series.reduce((acc, s) => Math.max(acc, getVal(d, s.key)), 0)), 1)
    : 1;

  const pointsForKey = (key: SeriesSpec["key"]) => {
    const pts: { x: number; y: number; value: number }[] = [];
    if (!data.length) return pts;
    data.forEach((d, i) => {
      const value = getVal(d, key);
      const x = margin.left + (i / Math.max(1, data.length - 1)) * innerW;
      const y = margin.top + innerH - (value / maxY) * innerH;
      pts.push({ x, y, value });
    });
    return pts;
  };

  const paths = series.map((s) => {
    const pts = pointsForKey(s.key);
    if (pts.length === 0)
      return {
        key: s.key,
        d: "",
        color: s.color,
        points: pts,
      };
    const d = pts.map((p, idx) => (idx === 0 ? `M ${p.x},${p.y}` : `L ${p.x},${p.y}`)).join(" ");
    return { key: s.key, d, color: s.color, points: pts };
  });

  // axis labels (dates)
  const dateLabels = data.map((d) => d.date);

  return (
    <svg
      width="100%"
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      style={{ display: "block" }}
    >
      {/* grid lines */}
      {[0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
        const y = margin.top + innerH * (1 - t);
        return (
          <line
            key={idx}
            x1={margin.left}
            y1={y}
            x2={width - margin.right}
            y2={y}
            stroke="#eee"
            strokeWidth={1}
          />
        );
      })}
      {/* series paths */}
      {paths.map((p) => (
        <path key={p.key} d={p.d} stroke={p.color} strokeWidth={2} fill="none" />
      ))}
      {/* data points */}
      {paths.map((p) =>
        p.points.map((pt, i) => (
          <circle
            key={`${p.key}-${i}`}
            cx={pt.x}
            cy={pt.y}
            r={3}
            fill={paths.find((pp) => pp.key === p.key)?.color || "#000"}
          >
            <title>
              {dateLabels[i]} {pt.value}
            </title>
          </circle>
        ))
      )}
      {/* point value labels: only show by default for single-series charts to avoid clutter */}
      {series.length === 1 &&
        paths.map((p) =>
          p.points.map((pt, i) => {
            const labelY = pt.y < margin.top + 14 ? pt.y + 16 : pt.y - 8;
            return (
              <text
                key={`${p.key}-value-${i}`}
                x={pt.x}
                y={labelY}
                fontSize={10}
                fontWeight={600}
                textAnchor="middle"
                fill={p.color}
              >
                {pt.value}
              </text>
            );
          })
        )}
      {/* x-axis labels */}
      {dateLabels.map((label, i) => {
        // show every 2nd label to avoid clutter
        if (i % 2 !== 0) return null;
        // compute x
        const x = margin.left + (i / Math.max(1, data.length - 1)) * innerW;
        return (
          <text key={`lbl-${i}`} x={x} y={height - 6} fontSize={10} textAnchor="middle" fill="#555">
            {label}
          </text>
        );
      })}
      {/* legend */}
      <g transform={`translate(${width - margin.right - 120}, ${margin.top})`}>
        {series.map((s, idx) => (
          <g key={s.key} transform={`translate(0, ${idx * 14})`}>
            <rect x={0} y={0} width={10} height={10} fill={s.color} />
            <text x={14} y={10} fontSize={10} fill="#333">
              {s.label}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
};

export default TrendChart;
