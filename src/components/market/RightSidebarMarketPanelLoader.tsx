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

  if (data?.ok) {
    priceUpdatedAt = fmtTimeCN(data?.asOf);

    // moves -> PriceDeltaGroup
    priceGroups = (data?.moves || []).map((g: any) => ({
      productName: g.productName,
      items: (g.items || []).map((it: any) => ({
        warehouse: it.warehouseName,
        delta: Number(it.delta) || 0,
      })),
    }));

    // index -> SxtIndexData
    if (data?.index) {
      indexData = {
        title: "钢信通指数（基准=1000）",
        startDate: data.index.baseDay || data.index.baseDate || "—",
        value: Number(data.index.point) || 1000,
        changePct: Number(data.index.today) || 0,
        series7d: [], // 暂时不做 7 日序列（后面你要的话再加接口）
        subIndexes: (data.index.components || []).map((c: any) => ({
          name: c.productName,
          pct: Number(c.pct) || 0,
        })),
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
