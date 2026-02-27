// src/lib/ai/qwen.ts

type QwenChatMessage = { role: "system" | "user" | "assistant"; content: string };

type QwenChatResponse = {
  choices?: Array<{
    message?: { content?: string | null };
  }>;
};

function getQwenConfig() {
  const baseUrl =
    process.env.QWEN_COMPAT_BASE_URL || process.env.QWEN_BASE_URL || "";
  const apiKey = process.env.QWEN_API_KEY || "";
  const model = process.env.QWEN_MODEL || "qwen-max";
  if (!baseUrl || !apiKey) {
    throw new Error("缺少 QWEN_COMPAT_BASE_URL/QWEN_BASE_URL 或 QWEN_API_KEY");
  }
  return { baseUrl, apiKey, model };
}

export async function callQwenChat(
  messages: QwenChatMessage[],
  opt?: { temperature?: number; maxTokens?: number }
) {
  const { baseUrl, apiKey, model } = getQwenConfig();

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      stream: false,
      temperature: opt?.temperature ?? 0.7,
      max_tokens: opt?.maxTokens ?? 800,
      messages,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Qwen 请求失败: ${text}`);
  }

  const json = (await res.json()) as QwenChatResponse;
  const content = json.choices?.[0]?.message?.content || "";
  return String(content || "").trim();
}

