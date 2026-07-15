// src/components/product-detail/InquirySidebar.tsx
"use client";

import { TrendingDown } from "lucide-react";

export default function InquirySidebar({
  items,
}: {
  items: {
    area: string;
    name: string;
    action: string;
    product: string;
    amount?: string;
    time: string;
  }[];
}) {
  return (
    <div className="w-full lg:w-1/3 bg-slate-50/30 flex flex-col">
      <div className="flex-1 flex flex-col min-h-0 bg-white border-t border-gray-100 relative">
        <div className="relative z-10 bg-orange-50/90 backdrop-blur-sm px-4 py-3 border-b border-orange-100 flex justify-between items-center">
          <h4 className="font-bold text-orange-900 text-xs flex items-center gap-2">
            <TrendingDown size={16} className="text-orange-500" /> Live Inquiries
          </h4>
          <div className="flex items-center gap-1.5 bg-white/80 px-2 py-0.5 rounded-full border border-orange-100 shadow-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
            <span className="text-[10px] text-orange-600 font-bold uppercase tracking-wide">
              Live
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-hidden relative bg-white h-[300px] lg:h-auto group">
          <div className="px-4 py-2 space-y-3 animate-scroll-vertical group-hover:[animation-play-state:paused]">
            {[...items, ...items].map((item, i) => (
              <div
                key={i}
                className="flex items-center justify-between text-[11px] border-b border-gray-50 pb-2 last:border-0 border-dashed"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded shrink-0 font-medium">
                    {item.area}
                  </span>
                  <span className="text-gray-700 font-medium truncate max-w-[70px]">
                    {item.name}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`font-bold ${item.action === "Order" ? "text-red-500" : "text-blue-500"}`}
                  >
                    {item.action}
                  </span>
                  <span className="text-gray-500 bg-gray-50 px-1.5 rounded-full scale-90">
                    {item.product}
                  </span>
                </div>
                <span className="text-gray-300 scale-90 shrink-0 tabular-nums font-mono">
                  {item.time}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
