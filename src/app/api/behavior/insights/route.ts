// src/app/api/behavior/insights/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  try {
    const { productId, metric, days } = await req.json();

    if (!productId || !metric) {
      return NextResponse.json({ ok: false, message: "参数缺失" });
    }

    // 1) 时间过滤
    let timeFilter: Record<string, unknown> = {};
    if (Number(days) > 0) {
      const from = new Date();
      from.setHours(0, 0, 0, 0);
      from.setDate(from.getDate() - Number(days));
      timeFilter = { gte: from };
    }

    const map = {
      views: "view_time",
      favorites: "favorite",
      calls: "call",
      wechats: "wechat",
    };

    // 2) 读取按日汇总
    const rows = await prisma.behavior_daily_stats.findMany({
      where: {
        productId: Number(productId),
        behavior: map[metric as keyof typeof map],
        ...(Number(days) > 0 ? { date: timeFilter } : {}),
      },
      orderBy: { date: "asc" },
    });

    if (!rows.length) {
      return NextResponse.json({
        ok: false,
        message: "暂无数据，AI 无法生成趋势解读。",
      });
    }

    // 3) 构造趋势数组
    const trendMap: Record<string, number> = {};

    for (const row of rows) {
      const d = row.date.toISOString().split("T")[0];
      if (!trendMap[d]) trendMap[d] = 0;
      trendMap[d] += Number(row.count || 0);
    }

    const trendArray = Object.keys(trendMap).map((d) => ({
      date: d,
      value: trendMap[d],
    }));

    // 4) 组织 AI Prompt
    const prompt = `
你是一个数据趋势分析专家。
下面是产品 ${productId} 在最近 ${days} 天的【${metric}】趋势数据：

${JSON.stringify(trendArray, null, 2)}

请根据曲线变化，分析：
1. 是否上升、下降、还是波动？
2. 是否出现关键变化点？
3. 可能的原因（结合用户行为推测）。
4. 给出商机 + 销售建议。

请用简体中文输出，语气简洁专业。
    `;

    // 5) 调用通义千问
    const apiKey = process.env.QWEN_API_KEY;
    const baseURL =
      process.env.QWEN_COMPAT_BASE_URL || process.env.QWEN_BASE_URL || "";

    const aiRes = await fetch(`${baseURL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "qwen-max",
        messages: [{ role: "user", content: prompt }],
      }),
    });

    const aiData = await aiRes.json();

    if (!aiData.choices) {
      return NextResponse.json({
        ok: false,
        message: "AI 无法生成，请稍后重试。",
      });
    }

    return NextResponse.json({
      ok: true,
      text: aiData.choices[0].message.content,
    });
  } catch (err) {
    console.error("AI 解读接口报错:", err);
    return NextResponse.json({
      ok: false,
      message: "服务器错误，无法生成 AI 趋势解读。",
    });
  }
}
