// src/app/admin/(auth)/ai/recall/page.tsx
"use client";

import { useState } from "react";
import { useAiMemorySearch } from "@/hooks/useAiMemorySearch";
import { useAiMemoryRecall } from "@/hooks/useAiMemoryRecall";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Loader2, Brain, CalendarDays } from "lucide-react";
import { formatDateTimeInShanghai } from "@/lib/date";

export default function AiMemoryRecallPage() {
  const [keyword, setKeyword] = useState("");
  const [query, setQuery] = useState("");
  const [summaryMsg, setSummaryMsg] = useState("");
  const [summarizing, setSummarizing] = useState(false);

  // ✅ 搜索记忆
  const { memories: searchResults, isLoading } = useAiMemorySearch(query);
  // ✅ 默认最近记忆
  const { memories: recentMemories } = useAiMemoryRecall(10);
  const data = query ? searchResults : recentMemories;
  const list = Array.isArray(data) ? data.filter(isMemoryItem) : [];

  /** 📅 手动触发自动总结 */
  async function handleSummary() {
    try {
      setSummarizing(true);
      setSummaryMsg("正在生成当日总结...");
      const res = await fetch("/api/memory/summary", { method: "POST" });
      const json = await res.json();
      if (json.success) {
        setSummaryMsg("✅ 总结完成：" + (json.aiSummaryText?.slice(0, 60) || ""));
      } else {
        setSummaryMsg("❌ 总结失败：" + (json.message || "未知错误"));
      }
    } catch (err) {
      console.error("❌ 生成总结失败:", err);
      setSummaryMsg("⚠️ 网络错误或服务器异常");
    } finally {
      setSummarizing(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 p-6">
      {/* ===== 顶部标题栏 ===== */}
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Brain className="text-green-600" /> AI 记忆检索中心
        </h1>

        <button
          onClick={handleSummary}
          disabled={summarizing}
          className={`flex items-center gap-2 px-4 py-2 rounded-md text-white ${
            summarizing ? "bg-gray-400" : "bg-green-600 hover:bg-green-700"
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          {summarizing ? "生成中..." : "生成当日总结"}
        </button>
      </div>

      {/* ===== 搜索栏 ===== */}
      <div className="flex gap-2 mb-6">
        <Input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="输入关键词搜索历史记忆..."
          className="w-full max-w-lg"
        />
        <button
          onClick={() => setQuery(keyword.trim())}
          className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
        >
          搜索
        </button>
      </div>

      {/* ===== 状态提示 ===== */}
      {summaryMsg && (
        <div className="mb-4 text-sm text-gray-600 bg-gray-100 p-3 rounded-md border border-gray-200">
          {summaryMsg}
        </div>
      )}

      {/* ===== 数据区 ===== */}
      {isLoading ? (
        <div className="flex items-center gap-2 text-gray-500">
          <Loader2 className="animate-spin h-4 w-4" /> 正在加载记忆...
        </div>
      ) : (
        <div className="grid gap-4">
          {list.length ? (
            list.map((m) => (
              <Card key={m.id} className="border border-gray-200">
                <CardHeader className="pb-1">
                  <div className="flex justify-between text-sm text-gray-500">
                    <span>{formatDateTimeInShanghai(m.created_at)}</span>
                    <span>重要度：{m.importance}</span>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="whitespace-pre-wrap leading-relaxed text-gray-800">
                    {m.content || "（无内容）"}
                  </p>
                </CardContent>
              </Card>
            ))
          ) : (
            <p className="text-gray-400 text-sm">暂无相关记忆。</p>
          )}
        </div>
      )}
    </main>
  );
}

type MemoryItem = {
  id: number;
  created_at: string;
  importance: number;
  content: string;
};

function isMemoryItem(value: unknown): value is MemoryItem {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "number" &&
    typeof record.created_at === "string" &&
    typeof record.importance === "number" &&
    typeof record.content === "string"
  );
}
