import { useState, useCallback } from "react";

// 请求选项类型
export interface OpenCodeQwenOptions {
  onSuccess?: (response: string, data?: OpenCodeQwenResponse) => void;
  onError?: (error: string) => void;
  onStart?: () => void;
  onComplete?: () => void;
}

// 请求参数类型
export interface ChatParams {
  prompt: string;
  context?: string;
  language?: string;
  temperature?: number;
  maxTokens?: number;
  model?: string;
}

export interface CompletionParams {
  code: string;
  language?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface ReviewParams {
  code: string;
  language?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface ExplainParams {
  code: string;
  language?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface DebugParams {
  code: string;
  error: string;
  language?: string;
  temperature?: number;
  maxTokens?: number;
}

type RequestParams =
  | ChatParams
  | CompletionParams
  | ReviewParams
  | ExplainParams
  | DebugParams
  | Record<string, unknown>;

// 响应类型
export interface OpenCodeQwenResponse {
  success: boolean;
  data?: string;
  error?: string;
  usage?: Record<string, unknown> | null;
  latency?: number;
  model?: string;
  timestamp?: string;
}

// 主要 Hook
export function useOpenCodeQwen(options?: OpenCodeQwenOptions) {
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<OpenCodeQwenResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 清除状态
  const clearState = useCallback(() => {
    setResponse(null);
    setError(null);
  }, []);

  // 通用请求函数
  const makeRequest = useCallback(
    async (
      type: string,
      params: RequestParams
    ): Promise<OpenCodeQwenResponse> => {
      setLoading(true);
      setError(null);
      setResponse(null);

      options?.onStart?.();

      try {
        const res = await fetch("/api/opencode/qwen", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ type, ...params }),
        });

        const data = (await res.json()) as OpenCodeQwenResponse;

        if (data.success) {
          setResponse(data);
          options?.onSuccess?.(data.data || "", data);
        } else {
          const errorMsg = data.error || "请求失败";
          setError(errorMsg);
          options?.onError?.(errorMsg);
        }

        return data;
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : "网络错误";
        setError(errorMsg);
        options?.onError?.(errorMsg);

        const errorResponse: OpenCodeQwenResponse = {
          success: false,
          error: errorMsg,
        };
        return errorResponse;
      } finally {
        setLoading(false);
        options?.onComplete?.();
      }
    },
    [options]
  );

  // 通用聊天
  const chat = useCallback(
    async (params: ChatParams): Promise<OpenCodeQwenResponse> => {
      return await makeRequest("chat", params);
    },
    [makeRequest]
  );

  // 代码补全
  const complete = useCallback(
    async (params: CompletionParams): Promise<OpenCodeQwenResponse> => {
      return await makeRequest("completion", params);
    },
    [makeRequest]
  );

  // 代码审查
  const review = useCallback(
    async (params: ReviewParams): Promise<OpenCodeQwenResponse> => {
      return await makeRequest("review", params);
    },
    [makeRequest]
  );

  // 代码解释
  const explain = useCallback(
    async (params: ExplainParams): Promise<OpenCodeQwenResponse> => {
      return await makeRequest("explain", params);
    },
    [makeRequest]
  );

  // 代码调试
  const debug = useCallback(
    async (params: DebugParams): Promise<OpenCodeQwenResponse> => {
      return await makeRequest("debug", params);
    },
    [makeRequest]
  );

  // 健康检查
  const checkHealth = useCallback(async (): Promise<OpenCodeQwenResponse> => {
    try {
      const res = await fetch("/api/opencode/qwen?action=health");
      const data = (await res.json()) as OpenCodeQwenResponse;
      return data;
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "健康检查失败";
      return {
        success: false,
        error: errorMsg,
      };
    }
  }, []);

  return {
    loading,
    response,
    error,
    chat,
    complete,
    review,
    explain,
    debug,
    checkHealth,
    clearState,
  };
}

// 简化版 Hook - 只返回常用方法
export function useQwenChat(options?: OpenCodeQwenOptions) {
  const { loading, response, error, chat, clearState } = useOpenCodeQwen(options);

  return {
    loading,
    response,
    error,
    chat,
    clearState,
  };
}

// 代码助手专用 Hook
export function useQwenCodeHelper(options?: OpenCodeQwenOptions) {
  const { loading, response, error, complete, review, explain, debug, clearState } =
    useOpenCodeQwen(options);

  return {
    loading,
    response,
    error,
    complete,
    review,
    explain,
    debug,
    clearState,
  };
}

// 快速调用函数 - 不使用 Hook 场景
export class OpenCodeQwenClient {
  private static async request(
    type: string,
    params: RequestParams
  ): Promise<OpenCodeQwenResponse> {
    try {
      const res = await fetch("/api/opencode/qwen", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ type, ...params }),
      });

      return (await res.json()) as OpenCodeQwenResponse;
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "网络错误",
      };
    }
  }

  static async chat(params: ChatParams): Promise<OpenCodeQwenResponse> {
    return await this.request("chat", params);
  }

  static async complete(params: CompletionParams): Promise<OpenCodeQwenResponse> {
    return await this.request("completion", params);
  }

  static async review(params: ReviewParams): Promise<OpenCodeQwenResponse> {
    return await this.request("review", params);
  }

  static async explain(params: ExplainParams): Promise<OpenCodeQwenResponse> {
    return await this.request("explain", params);
  }

  static async debug(params: DebugParams): Promise<OpenCodeQwenResponse> {
    return await this.request("debug", params);
  }

  static async health(): Promise<OpenCodeQwenResponse> {
    try {
      const res = await fetch("/api/opencode/qwen?action=health");
      return (await res.json()) as OpenCodeQwenResponse;
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "健康检查失败",
      };
    }
  }
}

export default useOpenCodeQwen;
