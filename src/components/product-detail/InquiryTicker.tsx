// src/components/product-detail/InquiryTicker.tsx
"use client";

import { TrendingDown } from "lucide-react";

const DEFAULT_INQUIRY_LIST = [
  {
    area: "Beijing",
    name: "Mr. Liu",
    action: "Locked",
    product: "Hot Rolled Strip",
    amount: "32 tons",
    time: "2 min ago",
  },
  {
    area: "Hebei",
    name: "Mr. Wang",
    action: "Inquiry",
    product: "Galvanized Square Pipe",
    amount: "FTL",
    time: "5 min ago",
  },
  {
    area: "Shandong",
    name: "Mr. Zhang",
    action: "Order",
    product: "Angle Steel",
    amount: "15 tons",
    time: "8 min ago",
  },
  {
    area: "Tianjin",
    name: "Mr. Zhao",
    action: "Locked",
    product: "Q235B Strip",
    amount: "60 tons",
    time: "12 min ago",
  },
  {
    area: "Shanxi",
    name: "Mr. Li",
    action: "Inquiry",
    product: "Square Pipe",
    amount: "Multi-spec",
    time: "15 min ago",
  },
  {
    area: "Inner Mongolia",
    name: "Mr. Sun",
    action: "Order",
    product: "Channel Steel",
    amount: "28 tons",
    time: "20 min ago",
  },
  {
    area: "Beijing",
    name: "Mr. Zhou",
    action: "Inquiry",
    product: "Galvanized Pipe",
    amount: "Project",
    time: "25 min ago",
  },
];

export default function InquiryTicker({
  list = DEFAULT_INQUIRY_LIST,
}: {
  list?: Array<{
    area: string;
    name: string;
    action: string;
    product: string;
    amount?: string;
    time: string;
  }>;
}) {
  const data = list?.length ? list : DEFAULT_INQUIRY_LIST;

  return (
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
          {[...data, ...data].map((item, i) => (
            <div
              key={i}
              className="flex items-center justify-between text-[11px] border-b border-gray-50 pb-2 last:border-0 border-dashed"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded shrink-0 font-medium">
                  {item.area}
                </span>
                <span className="text-gray-700 font-medium truncate max-w-[70px]">{item.name}</span>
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
  );
}
