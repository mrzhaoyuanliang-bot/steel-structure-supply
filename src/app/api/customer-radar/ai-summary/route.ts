type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { score, views, favorites, calls, wechats, durationSum } = body;

    const prompt = `
你是销售AI助手，请根据以下客户行为给出一句话摘要，要求简短、有用。

数据：
- 浏览次数：${views}
- 收藏次数：${favorites}
- 微信咨询：${wechats}
- 电话咨询：${calls}
- 总停留时间：${durationSum} 秒
- 客户评分：${score}

输出示例：
"该客户对产品有持续关注，但尚未深入沟通，可提示进一步引导。"
`;

    // 使用 fetch 直接调用通义千问 Compatible API
    const res = await fetch("https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.QWEN_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.QWEN_MODEL || "qwen-max",
        messages: [
          { role: "system", content: "你是一名面向销售的 AI 客户分析助手" },
          { role: "user", content: prompt },
        ],
      }),
    });

    const json = (await res.json()) as unknown;
    const jsonRecord = asRecord(json);
    const choices = Array.isArray(jsonRecord?.choices) ? jsonRecord?.choices : [];
    const first = asRecord(choices[0]);
    const message = asRecord(first?.message);
    const aiReply = (message?.content as string) || "无法生成摘要";

    return Response.json({ ok: true, summary: aiReply });
  } catch (err) {
    console.error(err);
    return Response.json({ ok: false, error: "AI 生成失败" });
  }
}
