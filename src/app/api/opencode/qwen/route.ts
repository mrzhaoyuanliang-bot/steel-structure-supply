import { NextRequest, NextResponse } from "next/server";
import {
  callOpenCodeChat,
  callOpenCodeCompletion,
  callOpenCodeReview,
  callOpenCodeExplain,
  callOpenCodeDebug,
  checkQwenHealth,
  QWEN_MODELS,
} from "@/lib/ai/opencode-qwen";

// 运行在 Node 环境 & 关闭静态缓存
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 支持的请求类型
type RequestType = "chat" | "completion" | "review" | "explain" | "debug" | "health";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getString(body: Record<string, unknown>, key: string): string | undefined {
  const value = body[key];
  return typeof value === "string" ? value : undefined;
}

function getNumber(body: Record<string, unknown>, key: string): number | undefined {
  const value = body[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

// 请求体验证
function validateRequest(
  type: RequestType,
  body: Record<string, unknown>
): { valid: boolean; error?: string } {
  switch (type) {
    case "health":
      return { valid: true };

    case "chat":
      if (!getString(body, "prompt")) {
        return { valid: false, error: "缺少 prompt 参数" };
      }
      break;

    case "completion":
      if (!getString(body, "code")) {
        return { valid: false, error: "缺少 code 参数" };
      }
      break;

    case "review":
    case "explain":
      if (!getString(body, "code")) {
        return { valid: false, error: "缺少 code 参数" };
      }
      break;

    case "debug":
      if (!getString(body, "code")) {
        return { valid: false, error: "缺少 code 参数" };
      }
      if (!getString(body, "error")) {
        return { valid: false, error: "缺少 error 参数" };
      }
      break;

    default:
      return { valid: false, error: "不支持的请求类型" };
  }

  return { valid: true };
}

// 主处理函数
async function handleRequest(
  type: RequestType,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const startTime = Date.now();

  try {
    let result: string;
    const usage: Record<string, unknown> = {};
    const prompt = getString(body, "prompt") || "";
    const code = getString(body, "code") || "";
    const context = getString(body, "context");
    const language = getString(body, "language") || "typescript";
    const temperature = getNumber(body, "temperature");
    const maxTokens = getNumber(body, "maxTokens");
    const model = getString(body, "model");

    switch (type) {
      case "health":
        const health = await checkQwenHealth();
        return {
          success: true,
          data: health,
          latency: Date.now() - startTime,
        };

      case "chat":
        result = await callOpenCodeChat({
          prompt,
          context,
          language,
          temperature,
          maxTokens,
          model,
        });
        break;

      case "completion":
        result = await callOpenCodeCompletion(code, language, {
          temperature,
          maxTokens,
        });
        break;

      case "review":
        result = await callOpenCodeReview(code, language, {
          temperature,
          maxTokens,
        });
        break;

      case "explain":
        result = await callOpenCodeExplain(code, language, {
          temperature,
          maxTokens,
        });
        break;

      case "debug":
        result = await callOpenCodeDebug(code, getString(body, "error") || "", language, {
          temperature,
          maxTokens,
        });
        break;

      default:
        throw new Error(`不支持的请求类型: ${type}`);
    }

    return {
      success: true,
      data: result,
      usage,
      latency: Date.now() - startTime,
      model: model || QWEN_MODELS.CHAT,
    };
  } catch (error) {
    console.error(`OpenCode 千问调用失败 (${type}):`, error);
    throw error;
  }
}

// GET 请求 - 健康检查和模型信息
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action") as RequestType;

    if (action === "health") {
      const health = await checkQwenHealth();
      return NextResponse.json({
        success: true,
        data: health,
        models: QWEN_MODELS,
        timestamp: new Date().toISOString(),
      });
    }

    // 默认返回模型信息
    return NextResponse.json({
      success: true,
      message: "OpenCode 千问模型 API",
      models: QWEN_MODELS,
      endpoints: {
        chat: "POST /api/opencode/qwen - 通用聊天",
        completion: "POST /api/opencode/qwen - 代码补全",
        review: "POST /api/opencode/qwen - 代码审查",
        explain: "POST /api/opencode/qwen - 代码解释",
        debug: "POST /api/opencode/qwen - 代码调试",
        health: "GET /api/opencode/qwen?action=health - 健康检查",
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("GET 请求处理失败:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "未知错误",
      },
      { status: 500 }
    );
  }
}

// POST 请求 - 主要功能接口
export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json();
    if (!isRecord(rawBody)) {
      return NextResponse.json(
        {
          success: false,
          error: "请求体格式无效",
        },
        { status: 400 }
      );
    }

    const { type, ...params } = rawBody;

    // 验证请求类型
    if (!type || typeof type !== "string") {
      return NextResponse.json(
        {
          success: false,
          error: "缺少 type 参数",
        },
        { status: 400 }
      );
    }

    const requestType = type as RequestType;

    // 验证请求参数
    const validation = validateRequest(requestType, params);
    if (!validation.valid) {
      return NextResponse.json(
        {
          success: false,
          error: validation.error,
        },
        { status: 400 }
      );
    }

    // 处理请求
    const result = await handleRequest(requestType, params);

    console.log(`✅ OpenCode 千问 ${type} 请求成功，耗时: ${result.latency}ms`);

    return NextResponse.json(result);
  } catch (error) {
    console.error("OpenCode 千问 API 调用失败:", error);

    const errorMessage = error instanceof Error ? error.message : "未知错误";

    return NextResponse.json(
      {
        success: false,
        error: errorMessage,
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}

// OPTIONS 请求 - CORS 支持
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  });
}
