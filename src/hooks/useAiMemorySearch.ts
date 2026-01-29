"use client";

import useSWR from "swr";

/**
 * 🧠 useAiMemorySearch
 * 用于关键词搜索 AI 记忆（模糊匹配 content、summary、module）
 * 支持参数：
 * - keyword：搜索关键字
 * - limit：返回条数（默认 10）
 */
export function useAiMemorySearch(keyword?: string, limit: number = 10) {
  const fetcher = (url: string) => fetch(url).then((res) => res.json());

  const { data, error, isLoading } = useSWR(
    keyword ? `/api/memory/read?keyword=${encodeURIComponent(keyword)}&limit=${limit}` : null,
    fetcher
  );

  return {
    memories: (data as any).data || [],
    isLoading,
    error,
  };
}

export default useAiMemorySearch;
