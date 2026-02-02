"use client";

import { useState, useRef, useEffect } from "react";
import { MessageCircle, X } from "lucide-react";
import AiBubble from "@/components/AiBubble";
import { useAiContext } from "@/providers/AIContextProvider";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export default function AiSalesAssistant() {
  const { context } = useAiContext(); // 🧠 当前页面上下文（产品、页面类型等）

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  // 🟡 自动滚动到底部
  const bottomRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!bottomRef.current) return;
    const timer = setTimeout(() => {
      bottomRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "end",
      });
    }, 50);
    return () => clearTimeout(timer);
  }, [messages]);

  async function sendMessage() {
    if (!input.trim()) return;

    const userMsg: ChatMessage = { role: "user", content: input.trim() };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/agent/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: userMsg.content,
          context, // 🔗 把当前页面上下文一并传给后端
        }),
      });

      const data = (await res.json()) as unknown;
      const record =
        typeof data === "object" && data !== null ? (data as Record<string, unknown>) : null;
      const nested =
        record && typeof record.data === "object" && record.data !== null
          ? (record.data as Record<string, unknown>)
          : null;

      // 兼容多种返回结构：{ reply } 或 { data: { reply } }
      const replyText =
        (typeof record?.reply === "string" ? record.reply : undefined) ||
        (typeof nested?.reply === "string" ? nested.reply : undefined) ||
        "AI 暂无回复内容。";

      const botMsg: ChatMessage = {
        role: "assistant",
        content: replyText,
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "⚠️ 网络异常，请稍后再试。",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {/* 圆形按钮 */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-[110px] right-6 z-[9000] flex h-12 w-12 
                     items-center justify-center rounded-full bg-black text-white 
                     shadow-xl hover:bg-gray-900 transition"
        >
          <MessageCircle size={22} />
        </button>
      )}

      {/* 聊天窗 */}
      {open && (
        <div
          className="fixed bottom-[110px] right-6 z-[9999] w-[360px] max-w-[92vw]
                     rounded-2xl bg-white shadow-2xl border border-gray-200 
                     flex flex-col overflow-hidden"
        >
          {/* 顶部 */}
          <div className="flex items-center justify-between px-4 py-3 border-b bg-gray-50">
            <div className="text-sm font-semibold">AI 销售助理</div>
            <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-700">
              <X size={18} />
            </button>
          </div>

          {/* 消息区域 */}
          <div className="flex-1 px-3 py-2 space-y-2 overflow-y-auto max-h-[260px]">
            {messages.map((m, i) => (
              <AiBubble key={i} role={m.role} text={m.content} />
            ))}

            {loading && <div className="text-xs text-gray-400">AI 正在输入…</div>}

            {/* 自动滚动锚点 */}
            <div ref={bottomRef} className="h-[1px]" />
          </div>

          {/* 输入框 */}
          <div className="flex items-center gap-2 px-3 py-2 border-t bg-white">
            <input
              className="flex-1 rounded-lg border px-3 py-1.5 text-sm outline-none 
                         focus:ring-2 focus:ring-black/50"
              placeholder="说点什么…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
            />

            <button
              onClick={sendMessage}
              className="rounded-lg bg-black px-3 py-1.5 text-xs 
                         font-medium text-white hover:bg-gray-900"
            >
              发送
            </button>
          </div>
        </div>
      )}
    </>
  );
}
