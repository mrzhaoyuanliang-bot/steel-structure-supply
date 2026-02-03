/* ==========================================================
 🤖 OpenCode 千问模型集成模块
 支持 qwen-max 等千问系列模型的完整集成
 ========================================================== */

// 类型定义
export interface QwenChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface QwenChatOptions {
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
}

export interface QwenChatResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
      role?: string;
    };
    finish_reason?: string;
    index?: number;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  model?: string;
  id?: string;
  object?: string;
  created?: number;
}

// 千问模型配置
export const QWEN_MODELS = {
  // 主要免费模型
  CHAT: "qwen-max", // 主要对话模型
  CODER: "qwen2.5-coder-32b-instruct", // 代码专用模型
  VL: "qwen-vl-max", // 视觉语言模型
  TURBO: "qwen-turbo", // 快速模型
  PLUS: "qwen-plus", // 增强模型
} as const;

// 获取千问模型配置
export function getQwenConfig() {
  const baseUrl = process.env.QWEN_COMPAT_BASE_URL || process.env.QWEN_BASE_URL;
  const apiKey = process.env.QWEN_API_KEY;
  const model = process.env.QWEN_MODEL || QWEN_MODELS.CHAT;
  const coderModel = process.env.QWEN_CODER_MODEL || QWEN_MODELS.CODER;

  if (!baseUrl) {
    throw new Error("❌ 缺少 QWEN_COMPAT_BASE_URL 或 QWEN_BASE_URL 环境变量");
  }
  if (!apiKey) {
    throw new Error("❌ 缺少 QWEN_API_KEY 环境变量");
  }

  return {
    baseUrl,
    apiKey,
    model,
    coderModel,
  };
}

// 核心千问聊天接口
export async function callQwenChat(
  messages: QwenChatMessage[],
  options: QwenChatOptions & { model?: string } = {}
): Promise<QwenChatResponse> {
  const { baseUrl, apiKey, model } = getQwenConfig();
  const selectedModel = options.model || model;

  const requestBody: Record<string, unknown> = {
    model: selectedModel,
    messages,
    stream: options.stream || false,
    temperature: options.temperature ?? 0.7,
    max_tokens: options.maxTokens ?? 2000,
  };

  // 可选参数
  if (options.topP !== undefined) requestBody.top_p = options.topP;
  if (options.frequencyPenalty !== undefined)
    requestBody.frequency_penalty = options.frequencyPenalty;
  if (options.presencePenalty !== undefined) requestBody.presence_penalty = options.presencePenalty;

  console.log(`🤖 调用千问模型: ${selectedModel}`);
  console.log(
    `📝 请求参数:`,
    JSON.stringify({ ...requestBody, messages: messages.length + " 条消息" })
  );

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`❌ 千问模型请求失败 (${response.status}):`, errorText);
    throw new Error(`千问模型请求失败: ${errorText}`);
  }

  const result = (await response.json()) as QwenChatResponse;
  console.log(`✅ 千问模型响应成功，使用 tokens: ${result.usage?.total_tokens || "未知"}`);

  return result;
}

// 便捷的文本回复接口
export async function callQwenText(
  prompt: string,
  options: QwenChatOptions & { model?: string; systemPrompt?: string } = {}
): Promise<string> {
  const messages: QwenChatMessage[] = [];

  if (options.systemPrompt) {
    messages.push({
      role: "system",
      content: options.systemPrompt,
    });
  }

  messages.push({
    role: "user",
    content: prompt,
  });

  const response = await callQwenChat(messages, options);
  const content = response.choices?.[0]?.message?.content || "";
  return String(content).trim();
}

// OpenCode 专用接口
export interface OpenCodeRequest {
  prompt: string;
  context?: string;
  language?: string;
  temperature?: number;
  maxTokens?: number;
  model?: string;
}

// OpenCode 通用聊天
export async function callOpenCodeChat(request: OpenCodeRequest): Promise<string> {
  const systemPrompt = `你是专业的编程助手和代码专家，精通各种编程语言和框架。
你能够提供高质量的代码建议、解决方案、最佳实践和代码审查。
回答要准确、简洁、可执行。${request.language ? `当前编程语言：${request.language}` : ""}`;

  const fullPrompt = request.context
    ? `上下文信息：\n${request.context}\n\n问题：${request.prompt}`
    : request.prompt;

  return await callQwenText(fullPrompt, {
    systemPrompt,
    temperature: request.temperature ?? 0.7,
    maxTokens: request.maxTokens ?? 2000,
    model: request.model,
  });
}

// OpenCode 代码补全
export async function callOpenCodeCompletion(
  code: string,
  language: string = "typescript",
  options: QwenChatOptions = {}
): Promise<string> {
  const systemPrompt = `你是${language}代码补全助手。请根据提供的代码上下文，准确补全代码。
要求：
1. 补全的代码要语法正确
2. 符合当前代码的编程风格
3. 保持代码的逻辑一致性
4. 只提供补全的代码部分，不要解释`;

  const prompt = `请补全以下${language}代码：\n\n\`\`\`${language}\n${code}\n\`\`\``;

  return await callQwenText(prompt, {
    systemPrompt,
    temperature: options.temperature ?? 0.3,
    maxTokens: options.maxTokens ?? 1000,
    model: QWEN_MODELS.CODER,
    ...options,
  });
}

// OpenCode 代码审查
export async function callOpenCodeReview(
  code: string,
  language: string = "typescript",
  options: QwenChatOptions = {}
): Promise<string> {
  const systemPrompt = `你是专业的代码审查专家。请分析提供的代码，从以下方面进行评估：
1. 代码质量和最佳实践
2. 潜在的bug和安全隐患
3. 性能优化建议
4. 代码可读性和维护性
5. 架构设计建议

请提供具体、可执行的改进建议。`;

  const prompt = `请审查以下${language}代码：\n\n\`\`\`${language}\n${code}\n\`\`\``;

  return await callQwenText(prompt, {
    systemPrompt,
    temperature: options.temperature ?? 0.5,
    maxTokens: options.maxTokens ?? 2000,
    ...options,
  });
}

// OpenCode 代码解释
export async function callOpenCodeExplain(
  code: string,
  language: string = "typescript",
  options: QwenChatOptions = {}
): Promise<string> {
  const systemPrompt = `你是代码解释专家。请用清晰易懂的方式解释代码的功能和实现逻辑。
要求：
1. 解释代码的整体功能和目的
2. 分析关键算法和逻辑
3. 解释重要的函数和变量
4. 如有复杂概念，用比喻等方式说明`;

  const prompt = `请解释以下${language}代码：\n\n\`\`\`${language}\n${code}\n\`\`\``;

  return await callQwenText(prompt, {
    systemPrompt,
    temperature: options.temperature ?? 0.6,
    maxTokens: options.maxTokens ?? 1500,
    ...options,
  });
}

// OpenCode 调试助手
export async function callOpenCodeDebug(
  code: string,
  error: string,
  language: string = "typescript",
  options: QwenChatOptions = {}
): Promise<string> {
  const systemPrompt = `你是调试专家。请分析代码和错误信息，找出问题所在并提供解决方案。
要求：
1. 分析错误原因
2. 提供具体的修复代码
3. 解释问题产生的原理
4. 给出预防类似错误的建议`;

  const prompt = `代码：\n\`\`\`${language}\n${code}\n\`\`\`\n\n错误信息：\n${error}\n\n请分析并提供解决方案。`;

  return await callQwenText(prompt, {
    systemPrompt,
    temperature: options.temperature ?? 0.4,
    maxTokens: options.maxTokens ?? 1500,
    ...options,
  });
}

// 模型能力检查
export async function checkQwenHealth(): Promise<{ ok: boolean; model: string; latency?: number }> {
  try {
    const startTime = Date.now();
    await callQwenText("你好", {
      systemPrompt: "你是一个测试助手",
      maxTokens: 10,
      temperature: 0.1,
    });
    const latency = Date.now() - startTime;
    const { model } = getQwenConfig();
    return { ok: true, model, latency };
  } catch (error) {
    console.error("千问模型健康检查失败:", error);
    return { ok: false, model: "unknown" };
  }
}

const openCodeQwenApi = {
  QWEN_MODELS,
  getQwenConfig,
  callQwenChat,
  callQwenText,
  callOpenCodeChat,
  callOpenCodeCompletion,
  callOpenCodeReview,
  callOpenCodeExplain,
  callOpenCodeDebug,
  checkQwenHealth,
};

export default openCodeQwenApi;
