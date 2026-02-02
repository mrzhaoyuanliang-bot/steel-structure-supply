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

// 请求体验证
function validateRequest(type: RequestType, body: any): { valid: boolean; error?: string } {
  switch (type) {
    case "health":
      return { valid: true };

    case "chat":
      if (!body.prompt || typeof body.prompt !== "string") {
        return { valid: false, error: "缺少 prompt 参数" };
      }
      break;

    case "completion":
      if (!body.code || typeof body.code !== "string") {
        return { valid: false, error: "缺少 code 参数" };
      }
      break;

    case "review":
    case "explain":
      if (!body.code || typeof body.code !== "string") {
        return { valid: false, error: "缺少 code 参数" };
      }
      break;

    case "debug":
      if (!body.code || typeof body.code !== "string") {
        return { valid: false, error: "缺少 code 参数" };
      }
      if (!body.error || typeof body.error !== "string") {
        return { valid: false, error: "缺少 error 参数" };
      }
      break;

    default:
      return { valid: false, error: "不支持的请求类型" };
  }

  return { valid: true };
}

// 主处理函数
async function handleRequest(type: RequestType, body: any): Promise<any> {
  const startTime = Date.now();

  try {
    let result: string;
    const usage: any = {};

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
          prompt: body.prompt,
          context: body.context,
          language: body.language,
          temperature: body.temperature,
          maxTokens: body.maxTokens,
          model: body.model,
        });
        break;

      case "completion":
        result = await callOpenCodeCompletion(body.code, body.language || "typescript", {
          temperature: body.temperature,
          maxTokens: body.maxTokens,
        });
        break;

      case "review":
        result = await callOpenCodeReview(body.code, body.language || "typescript", {
          temperature: body.temperature,
          maxTokens: body.maxTokens,
        });
        break;

      case "explain":
        result = await callOpenCodeExplain(body.code, body.language || "typescript", {
          temperature: body.temperature,
          maxTokens: body.maxTokens,
        });
        break;

      case "debug":
        result = await callOpenCodeDebug(body.code, body.error, body.language || "typescript", {
          temperature: body.temperature,
          maxTokens: body.maxTokens,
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
      model: body.model || QWEN_MODELS.CHAT,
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
    const body = await request.json();
    const { type, ...params } = body;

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
