"use client";
import { useState } from "react";
import { useAiMemoryRecall } from "@/hooks/useAiMemoryRecall";

export default function AiChatPage() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const { summaryText } = useAiMemoryRecall(10);

  async function handleSend() {
    const body = {
      prompt: `以下是历史上下文记忆：\n${summaryText}\n\n---\n现在用户输入：${input}`,
    };

    const res = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await res.json();
    setOutput(data.reply ?? "无返回内容");
  }

  return (
    <main className="p-6">
      <h1 className="font-bold mb-4">🧠 AI 智能对话（含记忆）</h1>
      <textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        className="border p-2 w-full h-24 mb-4"
        placeholder="输入问题..."
      />
      <button onClick={handleSend} className="bg-green-600 text-white px-4 py-2 rounded">
        发送
      </button>
      {output && (
        <div className="mt-4 border-t pt-4 text-gray-800 whitespace-pre-wrap">{output}</div>
      )}
    </main>
  );
}
