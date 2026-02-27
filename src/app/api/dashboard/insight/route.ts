// src/app/api/dashboard/insight/route.ts
import { NextResponse } from "next/server";
import { callQwen } from "@/lib/qwen";

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const { periodDays, total, trend, funnel, topProducts } = body || {};

    const asRecord = (value: unknown): Record<string, unknown> | null =>
      value && typeof value === "object" ? (value as Record<string, unknown>) : null;

    const toNum = (value: unknown) => {
      const n = Number(value);
      return Number.isFinite(n) ? n : 0;
    };

    const topList = Array.isArray(topProducts) ? topProducts : [];
    const trendList = Array.isArray(trend) ? trend : [];
    const totalRecord = asRecord(total) || {};
    const funnelRecord = asRecord(funnel) || {};

    const topText =
      topList
        .slice(0, 5)
        .map(
          (p, idx: number) => {
            const item = asRecord(p) || {};
            return `${idx + 1}）${item.productName || ""}（ID: ${item.productId || ""}）：浏览 ${toNum(
              item.views
            )}，收藏 ${toNum(item.favorites)}，电话 ${toNum(item.calls)}，微信 ${toNum(
              item.wechats
            )}`;
          }
        )
        .join("\n") || "暂无明显热门产品。";

    const trendSummary =
      trendList
        .map((d) => {
          const item = asRecord(d) || {};
          return `${item.date || ""}：浏览${toNum(item.views)}，收藏${toNum(
            item.favorites
          )}，电话${toNum(item.calls)}，微信${toNum(item.wechats)}`;
        })
        .join("；") || "暂无趋势数据。";

    const funnelText = `在最近 ${periodDays || "若干"} 天内：浏览 ${toNum(
      funnelRecord.views
    )} 次，收藏 ${toNum(funnelRecord.favorites)} 次，咨询（电话+微信） ${toNum(
      funnelRecord.consults
    )} 次。收藏率 ${toNum(funnelRecord.favRate) * 100}%，咨询率 ${
      toNum(funnelRecord.consultRate) * 100
    }%。`;

    const sysPrompt = `
你是一个钢材行业的销售数据分析师，请用【通俗、可执行】的文字解读下面的后台数据，给出：
1）整体趋势总结（是升温、降温还是平稳）；
2）关键亮点和需要注意的风险点；
3）补库存建议（哪些产品要重点关注）；
4）具体营销动作建议（例如：给哪些产品做专题、短视频、老客户回访、价格策略等）。

注意：
- 对象是钢材批发老板，不要写废话。
- 尽量分点列出，每一点前加上序号或小标题。
- 不要出现“作为AI模型”等说法。
`;

    const userContent = `
【总体统计】
- 浏览：${toNum(totalRecord.viewCount)}
- 收藏：${toNum(totalRecord.favCount)}
- 电话咨询：${toNum(totalRecord.callCount)}
- 微信咨询：${toNum(totalRecord.wechatCount)}
- 平均停留时间（秒）：${toNum(totalRecord.avgViewTime).toFixed(1)}

【漏斗】
${funnelText}

【热门产品 TOP】
${topText}

【日度趋势】
${trendSummary}
`;

    const insight = await callQwen({
      prompt: `${sysPrompt}\n\n${userContent}`.trim(),
      model: process.env.QWEN_MODEL || "qwen-plus",
    });

    return NextResponse.json({ ok: true, insight });
  } catch (err) {
    console.error("Dashboard insight error:", err);
    return NextResponse.json({ ok: false, error: "AI 解读失败，请稍后再试" }, { status: 500 });
  }
}
