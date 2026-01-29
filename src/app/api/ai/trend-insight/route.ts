// src/app/api/ai/trend-insight/route.ts
import { NextResponse } from "next/server";
import OpenAI from "openai";

const QWEN_API_KEY = process.env.QWEN_API_KEY;
const QWEN_BASE_URL = process.env.QWEN_BASE_URL;
const QWEN_MODEL = process.env.QWEN_MODEL || "qwen-vl-plus";

if (!QWEN_API_KEY || !QWEN_BASE_URL) {
  console.warn("[AI Trend Insight] QWEN_API_KEY 或 QWEN_BASE_URL 未配置，将无法使用 AI 解读功能");
}

// 前端传过来的数据结构（仅用于类型提示）
interface Last7DayItem {
  date: string;
  views: number;
  favorites?: number;
  wechat?: number;
  call?: number;
}

interface TrendInsightPayload {
  productId: number;
  productName?: string;
  period: string; // "7" | "30" | "0"
  stats: {
    viewCount: number;
    favCount: number;
    callCount: number;
    wechatCount: number;
    avgViewTime: number;
  };
  last7Days: Last7DayItem[];
}

export async function POST(req: Request) {
  try {
    if (!QWEN_API_KEY || !QWEN_BASE_URL) {
      return NextResponse.json(
        { ok: false, error: "AI 未配置，请检查 QWEN_API_KEY / QWEN_BASE_URL" },
        { status: 500 }
      );
    }

    const body = (await req.json()) as TrendInsightPayload;

    if (!body || !body.productId || !body.stats || !body.last7Days) {
      return NextResponse.json(
        { ok: false, error: "缺少必要参数（productId / stats / last7Days）" },
        { status: 400 }
      );
    }

    const { productId, productName, period, stats, last7Days } = body;

    const client = new OpenAI({
      apiKey: QWEN_API_KEY,
      baseURL: QWEN_BASE_URL,
    });

    // 适当截断，防止 body 太大
    const safeLast7 = last7Days.slice(-60);

    const periodText = period === "7" ? "最近 7 天" : period === "30" ? "最近 30 天" : "全部时间";

    const systemPrompt = `
你是一个【钢材销售后台】里的数据分析 AI 助手，负责帮老板解读“产品行为数据”。

要求输出风格：
1. 用简体中文，口吻专业但接地气，像资深运营给老板做汇报。
2. 尽量用条目 / 小标题输出，方便快速浏览。
3. 明确指出：趋势、异常、可能原因、建议动作，尤其是“下一步可以做什么”。

不要写废话，不要重复数据本身，要侧重“解读 + 建议”。
    `.trim();

    const userContent = `
【分析范围】
- 产品：${productName || `#${productId}`}
- 时间范围：${periodText}

【整体统计】
- 浏览次数(viewCount)：${stats.viewCount}
- 收藏次数(favCount)：${stats.favCount}
- 电话咨询(callCount)：${stats.callCount}
- 微信咨询(wechatCount)：${stats.wechatCount}
- 平均停留时间(秒, avgViewTime)：${stats.avgViewTime.toFixed(1)}

【最近趋势数据（按天聚合）】
（数组中每一项是：{ date, views, favorites?, wechat?, call? }）
${JSON.stringify(safeLast7, null, 2)}

请你按下面结构输出（保持 Markdown 标题）：
### 一、整体趋势结论
- 用 2～4 句话，概括浏览、收藏、咨询的大致走势（是上升、下降、持平、波动？）

### 二、细节观察
- 浏览量：有没有明显高峰 / 低谷？可能的原因有哪些（结合日期，比如工作日/周末、活动、改价等假设即可）
- 收藏与咨询：收藏/电话/微信，相对浏览量是否偏低或偏高？是否存在“看的人多，但咨询少”的情况？
- 停留时间：平均停留时间偏长还是偏短？说明用户是认真看、还是一扫而过？

### 三、风险 & 机会点
- 列出 2～4 条你认为的“风险点”（例如：流量下滑、收藏转化差、某天数据异常等）
- 列出 2～4 条“机会点”（例如：某几天效果好，可以复用；某类行为明显触发了更多咨询等）

### 四、给老板的具体建议
- 从【调整价格策略】【优化产品介绍/图片】【引导收藏】【引导加微信/电话】【推广节奏】这些方向里，给出 3～6 条非常具体、可执行的建议。
- 建议要和上面的分析有对应关系，不要写太空洞的话。
    `.trim();

    const completion = await client.chat.completions.create({
      model: QWEN_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent },
      ],
      temperature: 0.3,
    });

    const content = (completion.choices[0]?.message as any)?.content?.trim() || "";

    if (!content) {
      return NextResponse.json({ ok: false, error: "AI 返回内容为空" }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      insight: content,
    });
  } catch (err) {
    console.error("[AI Trend Insight] error:", err);
    return NextResponse.json({ ok: false, error: "AI 解读失败，请稍后再试" }, { status: 500 });
  }
}
