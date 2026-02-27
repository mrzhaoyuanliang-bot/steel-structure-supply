"use client";

import { Sparkles } from "lucide-react";

export default function AIFloatButton({
  onClick,
  loading,
}: {
  onClick: () => void;
  loading: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className="
        fixed right-6 bottom-24 z-50
        bg-emerald-500 text-slate-900
        px-4 py-2 rounded-full shadow-lg shadow-emerald-500/30
        flex items-center gap-2 text-sm font-medium
        hover:bg-emerald-400 transition
        disabled:opacity-60
      "
    >
      <Sparkles className="w-4 h-4" />
      {loading ? "AI 正在分析..." : "AI 立即生成动作"}
    </button>
  );
}
