"use client";

import Link from "next/link";
import { Boxes, ClipboardList, Factory, PackageSearch, Search } from "lucide-react";
import { useSiteSettings } from "@/hooks/useSiteSettings";

type HeroDataCabinProps = {
  className?: string;
};

const leftFeeds = [
  {
    href: "/products",
    icon: ClipboardList,
    title: "Specifications",
    desc: "Review products and common specs",
  },
  {
    href: "/products",
    icon: Boxes,
    title: "Product Range",
    desc: "Steel strip, pipe and profiles",
  },
  {
    href: "/projects",
    icon: Factory,
    title: "Fabrication",
    desc: "Custom cutting & processing",
  },
];

const rightFeeds = [
  {
    href: "/contact",
    icon: Search,
    title: "RFQ",
    desc: "Specification-based quotation",
  },
  {
    href: "/contact",
    icon: PackageSearch,
    title: "Contact",
    desc: "Send product requirements",
  },
];

export default function HeroDataCabin({ className = "" }: HeroDataCabinProps) {
  const { settings } = useSiteSettings();
  const companyName =
    settings?.company_name_en ||
    settings?.site_name_en ||
    settings?.company_name ||
    settings?.site_name ||
    "GXT Steel Hub";

  return (
    <div className={`relative h-[320px] ${className}`}>
      <div className="absolute inset-0 overflow-hidden rounded-[26px] border border-cyan-100/14 bg-[linear-gradient(135deg,rgba(8,18,24,0.9),rgba(13,32,39,0.84)_45%,rgba(5,15,21,0.92))] shadow-[0_22px_54px_rgba(0,0,0,0.42),inset_0_0_0_1px_rgba(255,255,255,0.045)] backdrop-blur-md">
        <div className="absolute inset-2 rounded-[21px] border border-white/7" />
        <div className="absolute left-0 top-14 h-16 w-1 rounded-r-full bg-yellow-300/80 shadow-[0_0_12px_rgba(250,204,21,0.5)]" />
        <div className="absolute right-0 top-16 h-10 w-1 rounded-l-full bg-yellow-300/75 shadow-[0_0_12px_rgba(250,204,21,0.45)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_54%_48%,rgba(34,211,238,0.12),transparent_32%),radial-gradient(circle_at_72%_70%,rgba(250,204,21,0.08),transparent_28%)]" />
        <div className="absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-cyan-100/32 to-transparent" />

        <div className="relative z-10 flex h-full flex-col p-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="line-clamp-2 text-[22px] font-black leading-tight text-white drop-shadow">
                {companyName}
              </div>
              <div className="mt-1 text-[12px] font-medium text-cyan-50/70">
                Products · Specs · Fabrication · RFQ
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 rounded-lg border border-cyan-100/15 bg-white/5 px-3 py-2 text-[12px] font-semibold text-cyan-50/80">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.9)]" />
              Data Live
            </div>
          </div>

          <div className="mt-5 grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_132px_minmax(0,1fr)] gap-3 pb-2">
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
                      <span className="line-clamp-2 text-[11px] leading-tight text-cyan-50/58">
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
              <div className="relative flex h-[120px] w-[120px] items-center justify-center rounded-full border border-yellow-200/35 bg-[radial-gradient(circle,rgba(250,204,21,0.25),rgba(8,23,31,0.84)_62%,rgba(6,18,24,0.96))] shadow-[0_0_52px_rgba(250,204,21,0.24),inset_0_0_38px_rgba(34,211,238,0.15)]">
                <span className="absolute inset-3 rounded-full border border-cyan-100/15" />
                <span className="absolute -inset-2 rounded-full border border-dashed border-yellow-200/20" />
                <div className="relative text-center">
                  <Boxes className="mx-auto h-9 w-9 text-yellow-200 drop-shadow" />
                  <div className="mt-2 text-[21px] font-black leading-none text-yellow-100">
                    GXT
                  </div>
                  <div className="mt-1.5 text-[12px] font-semibold text-cyan-50/70">
                    Steel Solutions
                  </div>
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
                    className="group flex min-h-[76px] items-center gap-3 rounded-2xl border border-cyan-200/20 bg-cyan-300/[0.065] px-3 py-3 transition duration-300 hover:border-yellow-200/50 hover:bg-yellow-200/10"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-300/15 text-cyan-100 ring-1 ring-cyan-100/25 group-hover:text-yellow-100">
                      <Icon className="h-6 w-6" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[16px] font-black text-white">
                        {item.title}
                      </span>
                      <span className="mt-0.5 line-clamp-2 text-[11px] leading-tight text-cyan-50/58">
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
