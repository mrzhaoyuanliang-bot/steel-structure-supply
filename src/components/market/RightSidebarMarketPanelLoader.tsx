// src/components/market/RightSidebarMarketPanelLoader.tsx
import RightSidebarMarketPanel from "@/components/market/RightSidebarMarketPanel";
import type { PriceDeltaGroup } from "@/components/market/PriceDeltaPanel";
import type { SxtIndexData } from "@/components/market/SxtIndexPanel";

export const dynamic = "force-dynamic";

function fmtTimeCN(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `今天 ${hh}:${mm}`;
}

export default async function RightSidebarMarketPanelLoader({
  className = "",
  heightClassName = "",
}: {
  className?: string;
  heightClassName?: string;
}) {
  // 服务器侧 fetch 自己的 API（no-store，保证实时）
  const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL || ""}/api/market/right-sidebar`, {
    cache: "no-store",
  });

  const data = await res.json().catch(() => null);

  // ===== 默认空 =====
  let priceUpdatedAt: string | undefined = undefined;
  let priceGroups: PriceDeltaGroup[] | undefined = undefined;
  let indexData: SxtIndexData | undefined = undefined;

  if (isRecord(data) && data.ok) {
    priceUpdatedAt = fmtTimeCN(readString(data.asOf));

    // moves -> PriceDeltaGroup
    priceGroups = toArray(data.moves)
      .map((g) => {
        const group = isRecord(g) ? g : {};
        const rawItems = Array.isArray(group.warehouses)
          ? group.warehouses
          : Array.isArray(group.items)
          ? group.items
          : [];
        const items = rawItems
          .map((it) => {
            const item = isRecord(it) ? it : {};
            const warehouse = readString(item.warehouseName || item.warehouse);
            const today = toNumber(item.todayPrice ?? item.marketPrice ?? item.today, NaN);
            const prev = toNumber(item.prevPrice ?? item.basePrice ?? item.prev, NaN);
            const deltaRaw =
              item.delta ??
              item.priceChange ??
              item.change ??
              (Number.isFinite(today) && Number.isFinite(prev) ? today - prev : 0);
            return {
              warehouse,
              delta: toNumber(deltaRaw, 0),
            };
          })
          .filter((it) => it.warehouse);

        return {
          productName: readString(group.productName || group.productType),
          items,
        };
      })
      .filter((g) => g.items.length > 0);

    // index -> SxtIndexData
    if (isRecord(data.index)) {
      indexData = {
        title: "钢信通指数（基准=1000）",
        startDate: readString(data.index.baseDay) || readString(data.index.baseDate) || "—",
        value: toNumber(data.index.point, 1000),
        changePct: toNumber(data.index.today, 0),
        series7d: [], // 暂时不做 7 日序列（后面你要的话再加接口）
        subIndexes: toArray(data.index.components).map((c) => {
          const comp = isRecord(c) ? c : {};
          return {
            name: readString(comp.productName),
            pct: toNumber(comp.pct, 0),
          };
        }),
        sourceText:
          "数据来源：钢信通自有报价（含税） · 指数篮子：热轧带钢/镀锌带钢/镀锌卷板/彩涂卷（等权）",
      };
    }
  }

  return (
    <RightSidebarMarketPanel
      className={className}
      heightClassName={heightClassName}
      priceUpdatedAt={priceUpdatedAt}
      priceGroups={priceGroups}
      indexData={indexData}
    />
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function toArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function readString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function toNumber(value: unknown, fallback: number): number {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}
