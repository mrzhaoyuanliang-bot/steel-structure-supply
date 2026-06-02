"use client";

import Link from "next/link";
import {
  Boxes,
  Database,
  Factory,
  PackageSearch,
  Search,
} from "lucide-react";

type HeroDataCabinProps = {
  className?: string;
};

const leftFeeds = [
  {
    href: "/prices",
    icon: Database,
    title: "厂家价格",
    desc: "每日更新，实时同步",
  },
  {
    href: "/products",
    icon: Boxes,
    title: "库存规格",
    desc: "现货库存，规格齐全",
  },
  {
    href: "/projects",
    icon: Factory,
    title: "加工资源",
    desc: "加工能力，定尺开平",
  },
];

const rightFeeds = [
  {
    href: "/prices",
    icon: Search,
    title: "价格查询",
    desc: "多维查询，快速精准",
  },
  {
    href: "/favorites",
    icon: PackageSearch,
    title: "收藏报价",
    desc: "收藏规格，生成报价单",
  },
];

export default function HeroDataCabin({ className = "" }: HeroDataCabinProps) {
  return (
    <div className={`relative h-[320px] ${className}`}>
      <div className="absolute inset-0 overflow-hidden rounded-[26px] border border-cyan-100/20 bg-[linear-gradient(135deg,rgba(8,18,24,0.94),rgba(13,32,39,0.9)_45%,rgba(5,15,21,0.96))] shadow-[0_28px_70px_rgba(0,0,0,0.5),inset_0_0_0_1px_rgba(255,255,255,0.06)] backdrop-blur-md">
        <div className="absolute inset-2 rounded-[21px] border border-white/10" />
        <div className="absolute left-0 top-14 h-20 w-1 rounded-r-full bg-yellow-300 shadow-[0_0_18px_rgba(250,204,21,0.85)]" />
        <div className="absolute right-0 top-16 h-12 w-1 rounded-l-full bg-yellow-300 shadow-[0_0_18px_rgba(250,204,21,0.85)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_54%_48%,rgba(34,211,238,0.18),transparent_32%),radial-gradient(circle_at_72%_70%,rgba(250,204,21,0.12),transparent_28%)]" />
        <div className="absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-cyan-100/50 to-transparent" />

        <div className="relative z-10 flex h-full flex-col p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-[24px] font-black leading-tight text-white drop-shadow">
                钢信通数据舱
              </div>
              <div className="mt-1 text-[12px] font-medium text-cyan-50/70">
                价格 · 现货 · 规格 · 报价
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 rounded-lg border border-cyan-100/15 bg-white/5 px-3 py-2 text-[12px] font-semibold text-cyan-50/80">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.9)]" />
              数据正常
            </div>
          </div>

          <div className="mt-5 grid min-h-0 flex-1 grid-cols-[1fr_1.18fr_1fr] gap-4 pb-2">
            <div className="flex min-h-0 flex-col justify-center gap-3">
              {leftFeeds.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.title}
                    href={item.href}
                    className="group flex min-h-[58px] items-center gap-3 rounded-xl border border-white/10 bg-white/[0.045] px-3 py-2.5 transition duration-300 hover:border-yellow-200/45 hover:bg-yellow-200/10"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-200/20 group-hover:text-yellow-100">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-bold text-white">
                        {item.title}
                      </span>
                      <span className="block truncate text-[11px] text-cyan-50/58">
                        {item.desc}
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>

            <div className="relative flex min-h-0 items-center justify-center">
              <svg
                className="absolute inset-0 h-full w-full"
                viewBox="0 0 190 150"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M3 40H42C55 40 54 70 70 70H92"
                  stroke="url(#heroCabinLine)"
                  strokeWidth="1.5"
                />
                <path
                  d="M3 75H55C66 75 68 75 92 75"
                  stroke="url(#heroCabinLine)"
                  strokeWidth="1.5"
                />
                <path
                  d="M3 110H42C55 110 54 82 70 82H92"
                  stroke="url(#heroCabinLine)"
                  strokeWidth="1.5"
                />
                <path
                  d="M98 62H116C128 62 126 35 140 35H187"
                  stroke="url(#heroCabinLine)"
                  strokeWidth="1.5"
                />
                <path
                  d="M98 88H116C128 88 126 114 140 114H187"
                  stroke="url(#heroCabinLine)"
                  strokeWidth="1.5"
                />
                <defs>
                  <linearGradient id="heroCabinLine" x1="0" y1="0" x2="190" y2="0">
                    <stop stopColor="#facc15" stopOpacity="0.1" />
                    <stop offset="0.52" stopColor="#fde68a" stopOpacity="0.85" />
                    <stop offset="1" stopColor="#facc15" stopOpacity="0.1" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="relative flex h-[136px] w-[136px] items-center justify-center rounded-full border border-yellow-200/35 bg-[radial-gradient(circle,rgba(250,204,21,0.25),rgba(8,23,31,0.84)_62%,rgba(6,18,24,0.96))] shadow-[0_0_52px_rgba(250,204,21,0.24),inset_0_0_38px_rgba(34,211,238,0.15)]">
                <span className="absolute inset-3 rounded-full border border-cyan-100/15" />
                <span className="absolute -inset-2 rounded-full border border-dashed border-yellow-200/20" />
                <div className="relative text-center">
                  <Boxes className="mx-auto h-9 w-9 text-yellow-200 drop-shadow" />
                  <div className="mt-2 text-[21px] font-black leading-none text-yellow-100">
                    钢信通
                  </div>
                  <div className="mt-1.5 text-[12px] font-semibold text-cyan-50/70">中控平台</div>
                </div>
              </div>
            </div>

            <div className="flex min-h-0 flex-col justify-center gap-4">
              {rightFeeds.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.title}
                    href={item.href}
                    className="group flex min-h-[76px] items-center gap-3 rounded-2xl border border-cyan-200/20 bg-cyan-300/[0.065] px-4 py-3 transition duration-300 hover:border-yellow-200/50 hover:bg-yellow-200/10"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-cyan-300/15 text-cyan-100 ring-1 ring-cyan-100/25 group-hover:text-yellow-100">
                      <Icon className="h-6 w-6" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[16px] font-black text-white">
                        {item.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-cyan-50/58">
                        {item.desc}
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
