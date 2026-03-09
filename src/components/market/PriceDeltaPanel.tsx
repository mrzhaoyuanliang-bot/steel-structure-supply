// src/components/market/PriceDeltaPanel.tsx
"use client";

import { useMemo, useState } from "react";

export type PriceDeltaItem = {
  warehouse: string;
  delta: number;
  basePrice?: number;
  marketPrice?: number;
  changePercent?: number;
  trend?: "up" | "down" | "flat";
};

export type PriceDeltaGroup = {
  productName: string;
  items: PriceDeltaItem[];
};

function DeltaBadge({ v }: { v: number }) {
  const sign = v >= 0 ? "+" : "";
  const text = `${sign}${v}`;

  const cls =
    v > 0
      ? "bg-rose-50 text-rose-700 border-rose-200"
      : v < 0
        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
        : "bg-gray-50 text-gray-700 border-gray-200";

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[11px] font-extrabold leading-none ${cls}`}
    >
      {text}
    </span>
  );
}

function Chip({ warehouse, delta, basePrice, marketPrice, changePercent, trend }: PriceDeltaItem) {
  const hasDetails = basePrice !== undefined && marketPrice !== undefined;
  const tooltipText = hasDetails
    ? `${warehouse}\n基础价: ${basePrice}\n市场价: ${marketPrice}\n变化: ${delta >= 0 ? "+" : ""}${delta} (${typeof changePercent === "number" ? (changePercent >= 0 ? "+" : "") + changePercent + "%" : "N/A"})`
    : `${warehouse} ${delta >= 0 ? "+" : ""}${delta}`;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 text-[12px] whitespace-nowrap ${
        trend === "up"
          ? "border-rose-200 bg-rose-50 text-rose-700"
          : trend === "down"
            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
            : "border-gray-200 bg-white text-gray-700"
      }`}
      title={tooltipText}
    >
      <span className="max-w-[72px] truncate font-semibold">{warehouse}</span>
      <DeltaBadge v={delta} />
      {typeof changePercent === "number" && (
        <span className="text-[10px] font-medium">
          ({changePercent >= 0 ? "+" : ""}
          {changePercent}%)
        </span>
      )}
    </span>
  );
}

function sortItems(items: PriceDeltaItem[]) {
  // ✅ 有动的优先展示（避免隐藏动了、露出的不动）
  return [...items].sort((a, b) => {
    const da = Number(a.delta) || 0;
    const db = Number(b.delta) || 0;

    const za = da === 0 ? 1 : 0;
    const zb = db === 0 ? 1 : 0;
    if (za !== zb) return za - zb;

    const aa = Math.abs(da);
    const ab = Math.abs(db);
    if (aa !== ab) return ab - aa;

    return String(a.warehouse || "").localeCompare(String(b.warehouse || ""), "zh");
  });
}

export default function PriceDeltaPanel({
  groups,
  maxPerProduct = 3,
}: {
  groups: PriceDeltaGroup[];
  maxPerProduct?: number;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const safeGroups = useMemo(() => (Array.isArray(groups) ? groups : []), [groups]);

  if (!safeGroups.length) return <div className="text-sm text-gray-400">暂无涨跌数据</div>;

  return (
    <div className="space-y-3">
      {safeGroups.map((g) => {
        const key = String(g.productName || "").trim();
        if (!key) return null;

        const isOpen = !!expanded[key];

        const cleaned = (g.items || [])
          .filter((x) => x && typeof x.warehouse === "string" && x.warehouse.trim() !== "")
          .map((x) => ({ warehouse: x.warehouse.trim(), delta: Number(x.delta) || 0 }));

        const items = sortItems(cleaned);

        const head = items.slice(0, maxPerProduct);
        const tail = items.slice(maxPerProduct);
        const moreCount = Math.max(0, tail.length);

        return (
          <div key={key} className="flex items-start justify-between gap-3">
            {/* 左：产品名 */}
            <div className="min-w-[84px] shrink-0 pt-1">
              <div className="text-[13px] font-extrabold text-gray-900">{key}</div>
            </div>

            {/* 右：一行不换行；窄宽度时可左右滑动（避免重叠/挤压） */}
            <div className="flex-1 min-w-0">
              {!isOpen ? (
                <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap pr-1">
                  {head.map((it) => (
                    <Chip
                      key={`${key}__${it.warehouse}`}
                      warehouse={it.warehouse}
                      delta={it.delta}
                    />
                  ))}

                  {/* ✅ 有更多才显示提示；在同一行右侧 */}
                  {moreCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => setExpanded((m) => ({ ...m, [key]: true }))}
                      className="inline-flex shrink-0 items-center rounded-full border border-gray-200 bg-gray-50 px-2 py-1 text-[12px] font-bold text-gray-700 hover:bg-gray-100 transition"
                      title="展开更多仓库"
                    >
                      更多 +{moreCount}
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="flex flex-wrap justify-end gap-2">
                  {items.map((it) => (
                    <Chip
                      key={`${key}__${it.warehouse}`}
                      warehouse={it.warehouse}
                      delta={it.delta}
                    />
                  ))}
                  {moreCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => setExpanded((m) => ({ ...m, [key]: false }))}
                      className="inline-flex items-center rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[12px] font-bold text-gray-700 hover:bg-gray-100 transition"
                      title="收起"
                    >
                      收起
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        );
      })}

      <div className="pt-1 text-[11px] text-gray-400" />
    </div>
  );
}
