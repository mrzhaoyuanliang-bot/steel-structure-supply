// src/hooks/useAiMemoryRecall.ts
"use client";
import { useEffect, useState } from "react";
import { formatDateTimeInShanghai } from "@/lib/date";

/**
 * 🧠 useAiMemoryRecall
 * 从数据库中读取最近的上下文记忆，用于在发起AI请求前拼接上下文。
 * 自动读取最近 N 条重要记忆。
 */
export function useAiMemoryRecall(limit: number = 10) {
  const [memories, setMemories] = useState<
    { id: number; content: string; importance: number; created_at: string }[]
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchMemory() {
      try {
        const res = await fetch(`/api/memory/read?limit=${limit}`);
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          setMemories(json.data);
        }
      } catch (err) {
        console.error("❌ 回忆加载失败:", err);
      } finally {
        setLoading(false);
      }
    }

    fetchMemory();
  }, [limit]);

  /** 拼接成上下文字符串（用于系统提示） */
  const summaryText = memories
    .map(
      (m) => `【${formatDateTimeInShanghai(m.created_at)}｜重要度：${m.importance}】\n${m.content}`
    )
    .join("\n\n");

  return { loading, memories, summaryText };
}
