/* ==========================================================
 🧠 通义千问 Qwen 封装模块
 支持通用问答 + OCR 识别 + 报价日报生成
========================================================== */

// ✅ 模型映射（集中管理）
export const QWEN_MODELS = {
  chat: process.env.QWEN_MODEL || "qwen-vl-plus", // 通用对话模型
  ocr: process.env.QWEN_MODEL_BILL || "qwen-vl-max", // OCR/票据识别模型
};

/* ==========================================================
 💬 通用对话（AI 报价 / 问答）
========================================================== */
export async function callQwen({
  prompt,
  model = QWEN_MODELS.chat,
}: {
  prompt: string;
  model?: string;
}) {
  if (!process.env.QWEN_API_KEY) {
    throw new Error("❌ 缺少 QWEN_API_KEY 环境变量");
  }

  const baseUrl = process.env.QWEN_COMPAT_BASE_URL || process.env.QWEN_BASE_URL;
  if (!baseUrl) {
    throw new Error("❌ 缺少 QWEN_BASE_URL / QWEN_COMPAT_BASE_URL 环境变量");
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.QWEN_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content:
            "你是钢铁行业智能助手，熟悉带钢、角钢、方管、H型钢、镀锌等钢材的价格逻辑与波动规律，回答要专业简洁。",
        },
        { role: "user", content: prompt },
      ],
    }),
  });

  const rawText = await response.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
  } catch {
    data = null;
  }

  if (!response.ok || !data) {
    console.error("❌ QWEN 请求错误：", data || rawText);
    const errorMessage =
      data && typeof data.error === "object"
        ? String((data.error as { message?: string }).message || "")
        : "";
    throw new Error(errorMessage || rawText || "QWEN 请求失败");
  }

  const choices = data?.choices as Array<{ message?: { content?: string } }> | undefined;
  return choices?.[0]?.message?.content || "⚠️ 未返回有效回答";
}

/* ==========================================================
 🧾 OCR 图片识别（用于票据 / 报价表）
========================================================== */
export async function callQwenOCR(fileBase64: string) {
  if (!process.env.QWEN_API_KEY) {
    throw new Error("❌ 缺少 QWEN_API_KEY 环境变量");
  }

  const baseUrl = process.env.QWEN_COMPAT_BASE_URL || process.env.QWEN_BASE_URL;
  if (!baseUrl) {
    throw new Error("❌ 缺少 QWEN_BASE_URL / QWEN_COMPAT_BASE_URL 环境变量");
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.QWEN_API_KEY}`,
    },
    body: JSON.stringify({
      model: QWEN_MODELS.ocr,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "请识别下图中的价格表或票据内容，并输出为可复制的表格文字。",
            },
            { type: "image_url", image_url: `data:image/png;base64,${fileBase64}` },
          ],
        },
      ],
    }),
  });

  const rawText = await response.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
  } catch {
    data = null;
  }
  if (!response.ok || !data) {
    console.error("❌ OCR 识别失败：", data || rawText);
    const errorMessage =
      data && typeof data.error === "object"
        ? String((data.error as { message?: string }).message || "")
        : "";
    throw new Error(errorMessage || rawText || "OCR 识别错误");
  }

  const choices = data?.choices as Array<{ message?: { content?: string } }> | undefined;
  return choices?.[0]?.message?.content || "⚠️ 未识别出有效内容";
}

/* ==========================================================
 📊 生成日报 / 市场摘要（基于产品与价格数据）
========================================================== */
export async function callQwenReport(dailyData: string) {
  const prompt = `
你是钢铁市场日报生成助手。
以下是今日钢信通上传的原始数据，请生成简洁的日报摘要，包含：
1. 主流品种涨跌趋势；
2. 原材料与库存变化；
3. 下游需求简评；
4. 市场综合判断。
---
${dailyData}
`;

  return await callQwen({ prompt, model: QWEN_MODELS.chat });
}
