"use client";

import Link from "next/link";

type Props = {
  active: "base" | "pipe" | "profile" | "section";
};

export default function WeightsModeTabs({ active }: Props) {
  return (
    <div className="flex flex-wrap gap-3 mb-6">
      <Link
        href="/weights/universal?mode=base"
        className={`px-4 py-2 rounded-xl border text-sm font-bold transition ${
          active === "base"
            ? "border-blue-500 bg-blue-50 text-blue-700"
            : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
        }`}
      >
        带钢｜C/Z型钢｜扁钢｜圆钢
      </Link>
      <Link
        href="/weights/universal?mode=pipe"
        className={`px-4 py-2 rounded-xl border text-sm font-bold transition ${
          active === "pipe"
            ? "border-blue-500 bg-blue-50 text-blue-700"
            : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
        }`}
      >
        管类
      </Link>
      <Link
        href="/weights/universal?mode=section"
        className={`px-4 py-2 rounded-xl border text-sm font-bold transition ${
          active === "profile" || active === "section"
            ? "border-blue-500 bg-blue-50 text-blue-700"
            : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
        }`}
      >
        型钢类
      </Link>
    </div>
  );
}
