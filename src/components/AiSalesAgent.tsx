"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bot, X, SendHorizonal, MessageSquare, Loader2 } from "lucide-react";

type AgentProps = {
  context?: {
    page?: string; // "home" | "prices" | "product-detail"
    productId?: number;
    productName?: string;
    spec?: string;
    material?: string;
    category?: string;
  };
  bottom?: number; // px
  right?: number; // px
};

type ChatMsg = { role: "user" | "agent"; text: string };

export default function AiSalesAgent({ context, bottom = 24, right = 24 }: AgentProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [msgs, setMsgs] = useState<ChatMsg[]>([
    {
      role: "agent",
      text: "您好！我是钢信通智能销售助手，请问需要哪种产品报价？（如：带钢 2.5×355）",
    },
  ]);
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  const placeholder = useMemo(() => {
    if (context?.productName) {
      return `例如：请报「${context.productName}${context.spec ? " " + context.spec : ""}」的含税价`;
    }
    return "请输入您的询价，如：带钢 2.5×355 含税价";
  }, [context?.productName, context?.spec]);

  const scrollToBottom = () => {
    requestAnimationFrame(() => listRef.current?.scrollTo({ top: 99999, behavior: "smooth" }));
  };

  const send = async () => {
    const q = input.trim();
    if (!q || sending) return;

    setMsgs((m) => [...m, { role: "user", text: q }]);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/admin/ai-sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, context }),
      });
      const data = await res.json();

      if (!data?.ok) {
        setMsgs((m) => [
          ...m,
          { role: "agent", text: `抱歉，暂时无法获取报价：${data?.message || "服务繁忙"}` },
        ]);
      } else {
        setMsgs((m) => [
          ...m,
          { role: "agent", text: data.answer || "已记录您的需求，我们会尽快回复。" },
        ]);
      }
    } catch {
      setMsgs((m) => [...m, { role: "agent", text: "网络异常，稍后重试。" }]);
    } finally {
      setSending(false);
      scrollToBottom();
    }
  };

  return (
    <>
      {/* 悬浮开关按钮 */}
      <button
        onClick={() => setOpen(true)}
        className="fixed z-[80] rounded-full shadow-lg bg-black text-white hover:bg-gray-800 transition-colors flex items-center justify-center"
        style={{ bottom, right, width: 56, height: 56 }}
        aria-label="AI 销售助手"
        title="AI 销售助手"
      >
        <Bot size={22} />
      </button>

      {/* 对话面板 */}
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed z-[90]"
            style={{ bottom: bottom + 72, right }}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18 }}
          >
            <div className="w-[320px] sm:w-[380px] bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
              {/* 头部 */}
              <div className="flex items-center justify-between px-4 py-3 border-b bg-gray-50">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-black text-white flex items-center justify-center">
                    <MessageSquare size={16} />
                  </div>
                  <div className="text-sm">
                    <div className="font-semibold">钢信通 · 智能销售助手</div>
                    <div className="text-gray-500">
                      {context?.productName
                        ? `${context.productName}${context.spec ? " · " + context.spec : ""}`
                        : "就您的询价聪明答复"}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setOpen(false)}
                  className="p-1 rounded-md text-gray-500 hover:bg-gray-100"
                  aria-label="关闭"
                >
                  <X size={18} />
                </button>
              </div>

              {/* 聊天区 */}
              <div ref={listRef} className="max-h-[44vh] overflow-auto px-4 py-3 space-y-3">
                {msgs.map((m, i) => (
                  <div
                    key={i}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`px-3 py-2 rounded-2xl text-sm leading-6 whitespace-pre-wrap ${
                        m.role === "user"
                          ? "bg-black text-white rounded-br-none"
                          : "bg-gray-100 text-gray-800 rounded-bl-none"
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                ))}
                {sending && (
                  <div className="flex justify-start">
                    <div className="px-3 py-2 rounded-2xl text-sm bg-gray-100 text-gray-600 flex items-center gap-2">
                      <Loader2 size={14} className="animate-spin" />
                      正在生成…
                    </div>
                  </div>
                )}
              </div>

              {/* 输入区 */}
              <div className="p-3 border-t bg-white">
                <div className="flex gap-2">
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && send()}
                    placeholder={placeholder}
                    className="flex-1 text-sm border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-black/30"
                  />
                  <button
                    onClick={send}
                    disabled={sending || !input.trim()}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-white transition ${
                      sending || !input.trim()
                        ? "bg-gray-400 cursor-not-allowed"
                        : "bg-black hover:bg-gray-900"
                    }`}
                  >
                    <SendHorizonal size={16} />
                    发送
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
