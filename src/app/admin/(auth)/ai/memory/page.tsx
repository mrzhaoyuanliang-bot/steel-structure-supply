// src/app/admin/(auth)/ai/memory/page.tsx
"use client";
import useSWR from "swr";
import { formatDateTimeInShanghai } from "@/lib/date";

type Memory = {
  id: number;
  content: string | null;
  created_at: string;
};

const fetcher = (url: string) =>
  fetch(url)
    .then((r) => r.json())
    .then((r) => r.data);

export default function AiMemoryPage() {
  const { data, error } = useSWR<Memory[]>("/api/memory/read", fetcher);

  if (error) return <div>❌ 加载失败</div>;
  if (!data) return <div>加载中...</div>;

  return (
    <main className="p-6">
      <h1 className="text-xl font-bold mb-4">🧠 AI 长期记忆库</h1>

      {data.length === 0 ? (
        <p className="text-gray-500">暂无记录</p>
      ) : (
        <ul className="space-y-3">
          {data.map((m) => (
            <li key={m.id} className="border-b pb-2">
              <p className="text-gray-800 whitespace-pre-wrap">{m.content ?? ""}</p>
              <small className="text-gray-500">{formatDateTimeInShanghai(m.created_at)}</small>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
