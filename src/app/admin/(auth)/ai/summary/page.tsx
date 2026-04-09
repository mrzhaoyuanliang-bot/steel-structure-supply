// src/app/admin/(auth)/ai/summary/page.tsx
"use client";

import { useState, useEffect } from "react";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Loader2, BookOpen, RefreshCw } from "lucide-react";
import { formatDateTimeInShanghai } from "@/lib/date";

export default function AiSummaryPage() {
  const [summaries, setSummaries] = useState<
    Array<{ id: number; created_at: string; importance: number; content: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // ✅ 加载总结列表
  async function fetchSummaries() {
    try {
      setLoading(true);
      const res = await fetch("/api/memory/read?type=总结&limit=30");
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setSummaries(json.data);
      } else {
        setSummaries([]);
      }
    } catch (err) {
      console.error("❌ 加载总结失败:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchSummaries();
  }, []);

  // 🔄 手动刷新
  async function handleRefresh() {
    setRefreshing(true);
    await fetchSummaries();
    setTimeout(() => setRefreshing(false), 600);
  }

  return (
    <main className="min-h-screen bg-gray-50 p-6">
      {/* ===== 顶部标题栏 ===== */}
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <BookOpen className="text-indigo-600" /> AI 记忆总结总览
        </h1>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className={`flex items-center gap-2 px-4 py-2 rounded-md text-white ${
            refreshing ? "bg-gray-400" : "bg-indigo-600 hover:bg-indigo-700"
          }`}
        >
          <RefreshCw className={`w-4 h-4 ${refreshing && "animate-spin"}`} />
          {refreshing ? "刷新中..." : "刷新列表"}
        </button>
      </div>

      {/* ===== 内容展示区 ===== */}
      {loading ? (
        <div className="flex items-center gap-2 text-gray-500">
          <Loader2 className="animate-spin h-4 w-4" /> 正在加载总结...
        </div>
      ) : summaries.length ? (
        <div className="grid gap-4">
          {summaries.map((s) => (
            <Card key={s.id} className="border border-gray-200">
              <CardHeader className="pb-1">
                <div className="flex justify-between text-sm text-gray-500">
                  <span>{formatDateTimeInShanghai(s.created_at)}</span>
                  <span>重要度：{s.importance}</span>
                </div>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap leading-relaxed text-gray-800">
                  {s.content?.length > 500
                    ? s.content.slice(0, 500) + "..."
                    : s.content || "（无内容）"}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <p className="text-gray-400 text-sm">暂无总结记录。</p>
      )}
    </main>
  );
}
