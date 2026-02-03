"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bot,
  X,
  SendHorizonal,
  MessageSquareText,
  Image as ImageIcon,
  Loader2,
  User,
  Building2,
} from "lucide-react";

type AiFloatingButtonProps = {
  context?: {
    page?: string;
    productId?: number;
    productName?: string;
    spec?: string;
    material?: string;
    category?: string;
  };
  userRole?: "buyer" | "seller"; // 新增：用户角色
  bottom?: number;
  right?: number;
};

export default function AiFloatingButton({
  context,
  userRole = "buyer",
  bottom = 24,
  right = 24,
}: AiFloatingButtonProps) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);

  // =============================
  // ✨ 快捷问题模板
  // =============================
  const quicks = useMemo(() => {
    const name = context?.productName ? `【${context.productName}】` : "该产品";
    const spec = context?.spec ? `（规格 ${context.spec}）` : "";
    return [
      `给我这款${name}${spec}的今日含税/不含税参考价与最新波动。`,
      `这款${name}${spec}有哪些可替代规格？重量、过磅差异如何？`,
      `基于${name}${spec}，按天津地区计算到厂价、含运费报价建议。`,
    ];
  }, [context?.productName, context?.spec]);

  // =============================
  // ⌨️ 快捷键开关（Ctrl / ⌘ + A）
  // =============================
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "a" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // =============================
  // 📤 发送消息（文字 / 图片）
  // =============================
  const handleSend = async () => {
    if (sending) return;
    setSending(true);
    setResult(null);

    try {
      let res;
      if (file) {
        // 图片上传模式
        const form = new FormData();
        form.append("file", file);
        form.append(
          "context",
          JSON.stringify({
            ...context,
            userRole,
            ts: Date.now(),
            source: "AiFloatingButton",
          })
        );
        if (question) form.append("question", question);

        res = await fetch("/api/admin/ai-hub", {
          method: "POST",
          body: form,
        });
      } else {
        // 纯文字模式
        res = await fetch("/api/admin/ai-hub", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question,
            context: {
              ...context,
              userRole,
              ts: Date.now(),
              source: "AiFloatingButton",
            },
          }),
        });
      }

      const data = await res.json();
      const text =
        data?.result || data?.answer || data?.message || data?.content || "⚠️ 未获取到AI返回内容。";

      setResult(text);
    } catch (err) {
      console.error("AI请求失败:", err);
      setResult("❌ 网络异常，请稍后再试。");
    } finally {
      setSending(false);
      setFile(null);
      setFilePreview(null);
    }
  };

  // =============================
  // 🧹 清空输入
  // =============================
  const handleClear = () => {
    setQuestion("");
    setResult(null);
    setFile(null);
    setFilePreview(null);
  };

  // =============================
  // 🖼️ 文件选择
  // =============================
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      setFile(selected);
      setFilePreview(URL.createObjectURL(selected));
    }
  };

  return (
    <>
      {/* 🔘 悬浮按钮 */}
      <button
        onClick={() => setOpen(true)}
        className="fixed z-[80] rounded-full shadow-lg bg-black text-white hover:bg-gray-800 transition-colors flex items-center justify-center"
        style={{ bottom, right, width: 56, height: 56 }}
        aria-label="AI 报价助手"
        title="AI 报价助手（⌘/Ctrl + A）"
      >
        <Bot size={22} />
      </button>

      {/* 💬 对话面板 */}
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
                    <Bot size={16} />
                  </div>
                  <div className="text-sm">
                    <div className="font-semibold">AI 报价助手</div>
                    <div className="text-gray-500 flex items-center gap-1">
                      {userRole === "seller" ? (
                        <>
                          <Building2 size={14} /> 商家模式
                        </>
                      ) : (
                        <>
                          <User size={14} /> 客户模式
                        </>
                      )}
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

              {/* 快捷问法 */}
              <div className="px-4 pt-3 space-y-2">
                <div className="flex items-center text-xs text-gray-500 gap-1">
                  <MessageSquareText size={14} />
                  常用问题（点击自动填充）
                </div>
                <div className="flex flex-wrap gap-2">
                  {quicks.map((q, i) => (
                    <button
                      key={i}
                      onClick={() => setQuestion(q)}
                      className="text-xs px-2.5 py-1.5 rounded-full border border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* 输入区 */}
              <div className="p-4 border-t mt-2">
                {/* 图片预览 */}
                  {filePreview && (
                  <div className="relative mb-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={filePreview}
                      alt="上传预览"
                      className="w-full rounded-md border object-contain max-h-40"
                    />
                    <button
                      onClick={() => {
                        setFile(null);
                        setFilePreview(null);
                      }}
                      className="absolute top-2 right-2 bg-black/60 text-white rounded-full p-1 hover:bg-black"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}

                <textarea
                  rows={3}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={
                    context?.productName
                      ? `例如：请给「${context.productName}${context.spec ? ` ${context.spec}` : ""}」今日含税/不含税参考价`
                      : "请输入你的问题（或上传图片识别报价单）"
                  }
                  className="w-full text-sm border rounded-lg p-3 outline-none focus:ring-2 focus:ring-black/40"
                />

                <div className="mt-3 flex gap-2 items-center">
                  {/* 上传图片 */}
                  <button
                    onClick={() => inputRef.current?.click()}
                    className="px-3 py-2 border rounded-lg flex items-center gap-1 text-sm hover:bg-gray-50"
                  >
                    <ImageIcon size={16} /> 上传图片
                  </button>
                  <input
                    ref={inputRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={handleFileChange}
                  />

                  {/* 发送 */}
                  <button
                    onClick={handleSend}
                    disabled={sending || (!question.trim() && !file)}
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-white transition text-sm
                      ${
                        sending || (!question.trim() && !file)
                          ? "bg-gray-400 cursor-not-allowed"
                          : "bg-black hover:bg-gray-900"
                      }`}
                  >
                    {sending ? (
                      <>
                        <Loader2 size={16} className="animate-spin" /> 发送中…
                      </>
                    ) : (
                      <>
                        <SendHorizonal size={16} /> 发送
                      </>
                    )}
                  </button>

                  {/* 清空 */}
                  <button
                    onClick={handleClear}
                    className="px-3 py-2 rounded-lg border text-sm hover:bg-gray-50"
                  >
                    清空
                  </button>
                </div>

                {/* 结果 */}
                {result && (
                  <div className="mt-3 text-sm rounded-lg border bg-gray-50 p-3 text-gray-800 max-h-44 overflow-auto whitespace-pre-wrap">
                    {result}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
