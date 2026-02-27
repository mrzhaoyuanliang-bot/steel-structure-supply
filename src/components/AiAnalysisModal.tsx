"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bot, X, BarChart3 } from "lucide-react";

/* ============================================================
   📊 通用 AI 行情分析弹窗组件
   可在任何页面调用，例如：
   <AiAnalysisModal
     trigger={<button className="btn">AI 行情分析</button>}
     context={{
       source: "product-detail",
       productName: "热轧带钢",
       spec: "2.5×355",
       material: "Q235B"
     }}
   />
============================================================ */

type AiAnalysisModalProps = {
  trigger?: React.ReactNode; // 自定义触发按钮
  context?: {
    source?: string;
    productName?: string;
    spec?: string;
    material?: string;
    category?: string;
  };
};

export default function AiAnalysisModal({ trigger, context }: AiAnalysisModalProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const handleAnalyze = async () => {
    setLoading(true);
    setResult(null);

    try {
      const res = await fetch("/api/admin/ai-hub", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: `请分析${context?.productName || "该产品"}（规格 ${
            context?.spec || "未知"
          }，材质 ${context?.material || "未知"}）的今日行情、含税价区间与走势。`,
          context,
        }),
      });

      const data = await res.json();

      if (data.ok) {
        setResult(data.answer || "AI 没有返回具体分析结果。");
      } else {
        setResult(data.message || "AI 分析失败，请稍后重试。");
      }
    } catch (err) {
      console.error("AI 行情分析出错:", err);
      setResult("⚠️ 网络或服务器错误，请稍后重试。");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* 触发按钮 */}
      <div onClick={() => setOpen(true)} className="inline-block cursor-pointer">
        {trigger || (
          <button className="flex items-center gap-1 px-3 py-2 rounded-md bg-black text-white text-sm hover:bg-gray-800 transition">
            <BarChart3 size={16} />
            AI 行情分析
          </button>
        )}
      </div>

      {/* 弹窗 */}
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[999] flex items-center justify-center bg-black/60 backdrop-blur-sm"
            onClick={() => setOpen(false)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="bg-white p-6 rounded-2xl w-[340px] sm:w-[420px] shadow-xl relative text-sm"
            >
              {/* 头部 */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 flex items-center justify-center bg-black text-white rounded-full">
                    <Bot size={16} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900">AI 行情分析</h3>
                    {context?.productName && (
                      <p className="text-xs text-gray-500">
                        {context.productName} {context.spec && `· ${context.spec}`}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => setOpen(false)}
                  className="text-gray-500 hover:text-gray-800"
                >
                  <X size={18} />
                </button>
              </div>

              {/* 内容 */}
              {!result && !loading && (
                <div className="text-gray-600 mb-4 text-sm">
                  点击下方按钮，AI 将基于产品信息生成行情分析报告。
                </div>
              )}

              {loading ? (
                <div className="text-gray-500 text-sm animate-pulse mt-3">
                  🤖 正在分析中，请稍候...
                </div>
              ) : result ? (
                <div className="mt-2 whitespace-pre-wrap text-gray-800 leading-relaxed max-h-64 overflow-auto border rounded-lg p-3 bg-gray-50">
                  {result}
                </div>
              ) : null}

              {/* 按钮区 */}
              <div className="mt-5 flex justify-end gap-3">
                <button
                  onClick={handleAnalyze}
                  disabled={loading}
                  className={`flex items-center gap-2 px-3 py-2 rounded-md text-white text-sm transition ${
                    loading ? "bg-gray-400 cursor-not-allowed" : "bg-black hover:bg-gray-800"
                  }`}
                >
                  <BarChart3 size={16} />
                  {loading ? "分析中…" : "开始分析"}
                </button>
                <button
                  onClick={() => setOpen(false)}
                  className="px-3 py-2 rounded-md border text-sm hover:bg-gray-50"
                >
                  关闭
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
