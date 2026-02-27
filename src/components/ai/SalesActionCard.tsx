"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Sparkles } from "lucide-react";

export default function SalesActionCard({ insight }: { insight?: string }) {
  const [open, setOpen] = useState(true);

  return (
    <div
      className="
        bg-[#0e0f11] 
        border border-[#1f2937]/50 
        rounded-2xl p-5 
        shadow-lg shadow-black/40 
        backdrop-blur-sm
        transition-all duration-300
      "
    >
      {/* 标题行 */}
      <div
        className="flex items-center justify-between cursor-pointer"
        onClick={() => setOpen(!open)}
      >
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-emerald-400" />
          <h2 className="text-lg font-semibold text-emerald-400">智能销售动作建议</h2>
        </div>

        {open ? (
          <ChevronUp className="text-gray-400 w-5 h-5" />
        ) : (
          <ChevronDown className="text-gray-400 w-5 h-5" />
        )}
      </div>

      {/* 内容区 */}
      {open && (
        <div className="mt-4 text-sm leading-relaxed text-gray-300 space-y-3">
          {/* AI 建议文本 */}
          {insight ? (
            <p className="whitespace-pre-wrap">{insight}</p>
          ) : (
            <p className="text-gray-500">点击 AI 按钮后，这里会显示智能建议。</p>
          )}

          {/* 固定销售 SOP：可选 */}
          <div className="pt-3 border-t border-gray-700/50">
            <p className="text-emerald-300 text-xs font-semibold mb-1">📌 老板操作手册（自动）</p>

            <ul className="list-disc list-inside space-y-1 text-gray-400 text-xs">
              <li>查看今日热度异常的产品，优先补库存或上调报价。</li>
              <li>对高意向客户执行：加微信 → 发送报价 → 跟进电话。</li>
              <li>若某产品 3 天点击上升 +20%，建议积极跟单判断原因。</li>
              <li>若某 IP 含多次深度浏览 → 触发智能外呼，催成交易。</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
