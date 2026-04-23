"use client";

import { useState } from "react";
import {
  useOpenCodeQwen,
  useQwenChat,
  useQwenCodeHelper,
  OpenCodeQwenClient,
} from "@/hooks/useOpenCodeQwen";
import type { OpenCodeQwenResponse } from "@/hooks/useOpenCodeQwen";

// 基础聊天组件示例
export function QwenChatExample() {
  const [prompt, setPrompt] = useState("");
  const { loading, response, error, chat } = useQwenChat({
    onSuccess: (data) => console.log("聊天成功:", data),
    onError: (error) => console.error("聊天失败:", error),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    await chat({
      prompt,
      language: "typescript",
      temperature: 0.7,
      maxTokens: 1000,
    });
  };

  return (
    <div className="max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-lg">
      <h2 className="text-2xl font-bold mb-4">千问聊天示例</h2>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-2">输入问题：</label>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-full p-3 border rounded-lg resize-none h-32"
            placeholder="请输入你的问题..."
            disabled={loading}
          />
        </div>

        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400"
        >
          {loading ? "思考中..." : "发送"}
        </button>
      </form>

      {error && (
        <div className="mt-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded">
          错误：{error}
        </div>
      )}

      {response?.data && (
        <div className="mt-4 p-3 bg-green-100 border border-green-400 text-green-700 rounded">
          <strong>AI 回复：</strong>
          <pre className="whitespace-pre-wrap mt-2">{response.data}</pre>
        </div>
      )}
    </div>
  );
}

// 代码助手组件示例
export function QwenCodeHelperExample() {
  const [code, setCode] = useState(`function fibonacci(n) {
  // 请补全这个函数
}`);
  const [activeTab, setActiveTab] = useState<"complete" | "review" | "explain">("complete");

  const { loading, response, error, complete, review, explain } = useQwenCodeHelper({
    onSuccess: (data) => console.log("代码助手响应:", data),
    onError: (error) => console.error("代码助手错误:", error),
  });

  const handleAction = async () => {
    switch (activeTab) {
      case "complete":
        await complete({ code, language: "javascript" });
        break;
      case "review":
        await review({ code, language: "javascript" });
        break;
      case "explain":
        await explain({ code, language: "javascript" });
        break;
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-6 bg-white rounded-lg shadow-lg">
      <h2 className="text-2xl font-bold mb-4">千问代码助手示例</h2>

      {/* 选项卡 */}
      <div className="flex space-x-4 mb-4">
        <button
          onClick={() => setActiveTab("complete")}
          className={`px-4 py-2 rounded ${
            activeTab === "complete" ? "bg-blue-600 text-white" : "bg-gray-200 text-gray-700"
          }`}
        >
          代码补全
        </button>
        <button
          onClick={() => setActiveTab("review")}
          className={`px-4 py-2 rounded ${
            activeTab === "review" ? "bg-blue-600 text-white" : "bg-gray-200 text-gray-700"
          }`}
        >
          代码审查
        </button>
        <button
          onClick={() => setActiveTab("explain")}
          className={`px-4 py-2 rounded ${
            activeTab === "explain" ? "bg-blue-600 text-white" : "bg-gray-200 text-gray-700"
          }`}
        >
          代码解释
        </button>
      </div>

      {/* 代码输入 */}
      <div className="mb-4">
        <label className="block text-sm font-medium mb-2">输入代码：</label>
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="w-full p-3 border rounded-lg font-mono text-sm resize-none h-48"
          disabled={loading}
        />
      </div>

      {/* 操作按钮 */}
      <button
        onClick={handleAction}
        disabled={loading}
        className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-400"
      >
        {loading
          ? "处理中..."
          : `${activeTab === "complete" ? "补全" : activeTab === "review" ? "审查" : "解释"}代码`}
      </button>

      {/* 错误显示 */}
      {error && (
        <div className="mt-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded">
          错误：{error}
        </div>
      )}

      {/* 响应显示 */}
      {response?.data && (
        <div className="mt-4 p-3 bg-green-100 border border-green-400 text-green-700 rounded">
          <strong>
            {activeTab === "complete"
              ? "补全结果"
              : activeTab === "review"
                ? "审查结果"
                : "解释结果"}
            ：
          </strong>
          <pre className="whitespace-pre-wrap mt-2 font-mono text-sm">{response.data}</pre>
        </div>
      )}
    </div>
  );
}

// 调试助手组件示例
export function QwenDebugExample() {
  const [code, setCode] = useState(`const users = ['Alice', 'Bob', 'Charlie'];
for (let i = 0; i <= users.length; i++) {
  console.log(users[i]);
}`);
  const [error, setError] = useState("Cannot read property 'toString' of undefined");

  const { loading, response, debug } = useOpenCodeQwen({
    onSuccess: (data, responseData) => {
      console.log("调试成功:", data);
      console.log("响应详情:", responseData);
    },
    onError: (error) => console.error("调试失败:", error),
  });

  const handleDebug = async () => {
    await debug({ code, error, language: "javascript" });
  };

  return (
    <div className="max-w-4xl mx-auto p-6 bg-white rounded-lg shadow-lg">
      <h2 className="text-2xl font-bold mb-4">千问调试助手示例</h2>

      {/* 代码输入 */}
      <div className="mb-4">
        <label className="block text-sm font-medium mb-2">出错的代码：</label>
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="w-full p-3 border rounded-lg font-mono text-sm resize-none h-32"
          disabled={loading}
        />
      </div>

      {/* 错误信息 */}
      <div className="mb-4">
        <label className="block text-sm font-medium mb-2">错误信息：</label>
        <textarea
          value={error}
          onChange={(e) => setError(e.target.value)}
          className="w-full p-3 border rounded-lg font-mono text-sm resize-none h-20"
          disabled={loading}
          placeholder="请粘贴错误信息..."
        />
      </div>

      {/* 调试按钮 */}
      <button
        onClick={handleDebug}
        disabled={loading}
        className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:bg-gray-400"
      >
        {loading ? "分析中..." : "开始调试"}
      </button>

      {/* 错误显示 */}
      {error && (
        <div className="mt-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded">
          错误：{error}
        </div>
      )}

      {/* 响应显示 */}
      {response?.data && (
        <div className="mt-4 p-3 bg-blue-100 border border-blue-400 text-blue-700 rounded">
          <strong>调试分析：</strong>
          <pre className="whitespace-pre-wrap mt-2">{response.data}</pre>
        </div>
      )}
    </div>
  );
}

// 健康检查组件示例
export function QwenHealthCheckExample() {
  const [healthStatus, setHealthStatus] = useState<OpenCodeQwenResponse | null>(null);
  const [checking, setChecking] = useState(false);

  const checkHealth = async () => {
    setChecking(true);
    try {
      const result = await OpenCodeQwenClient.health();
      setHealthStatus(result);
    } catch {
      setHealthStatus({ success: false, error: "健康检查失败" });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-lg">
      <h2 className="text-2xl font-bold mb-4">千问模型健康检查</h2>

      <button
        onClick={checkHealth}
        disabled={checking}
        className="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:bg-gray-400"
      >
        {checking ? "检查中..." : "检查模型状态"}
      </button>

      {healthStatus && (
        <div className="mt-4">
          {healthStatus.success ? (
            <div className="p-3 bg-green-100 border border-green-400 text-green-700 rounded">
              <strong>✅ 模型状态正常</strong>
              {healthStatus.data &&
                typeof (healthStatus as { data?: unknown }).data === "object" && (
                  <div className="mt-2 text-sm">
                    <p>
                      模型：
                      {
                        (
                          (healthStatus as { data?: unknown }).data as {
                            model?: string;
                            latency?: number;
                          }
                        )?.model
                      }
                    </p>
                    {((healthStatus as { data?: unknown }).data as { latency?: number })
                      ?.latency && (
                      <p>
                        延迟：
                        {
                          ((healthStatus as { data?: unknown }).data as { latency?: number })
                            ?.latency
                        }
                        ms
                      </p>
                    )}
                  </div>
                )}
            </div>
          ) : (
            <div className="p-3 bg-red-100 border border-red-400 text-red-700 rounded">
              <strong>❌ 模型状态异常</strong>
              <p className="mt-1">{healthStatus.error}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// 完整示例页面组件
export default function OpenCodeQwenExample() {
  const [activeExample, setActiveExample] = useState<"chat" | "code" | "debug" | "health">("chat");

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="container mx-auto px-4">
        <h1 className="text-4xl font-bold text-center mb-8">OpenCode 千问模型集成示例</h1>

        {/* 导航 */}
        <div className="flex justify-center space-x-4 mb-8">
          {(
            [
              { key: "chat", label: "聊天" },
              { key: "code", label: "代码助手" },
              { key: "debug", label: "调试助手" },
              { key: "health", label: "健康检查" },
            ] as const
          ).map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setActiveExample(key)}
              className={`px-6 py-3 rounded-lg font-medium transition-colors ${
                activeExample === key
                  ? "bg-blue-600 text-white"
                  : "bg-white text-gray-700 hover:bg-gray-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 示例内容 */}
        <div className="mb-8">
          {activeExample === "chat" && <QwenChatExample />}
          {activeExample === "code" && <QwenCodeHelperExample />}
          {activeExample === "debug" && <QwenDebugExample />}
          {activeExample === "health" && <QwenHealthCheckExample />}
        </div>
      </div>
    </div>
  );
}
