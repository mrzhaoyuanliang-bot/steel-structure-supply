// src/components/product-detail/DefaultDescription.tsx
"use client";

import { CheckCircle2, Clock, Factory, FileText, TrendingDown } from "lucide-react";
import React from "react";
import { useSiteSettings } from "@/hooks/useSiteSettings";

export default function DefaultDescription({
  product,
  modelText,
  materialDisplay,
}: {
  product: unknown;
  modelText: string;
  materialDisplay: string;
}) {
  const { settings } = useSiteSettings();
  const companyName = settings?.company_name || settings?.site_name || "Tianjin Steel Xintong Trading Co., Ltd.";
  const record = product && typeof product === "object" ? (product as Record<string, unknown>) : {};
  const productName = String(record.name || "");
  const standardText = String(record.standard || "GB/T");
  return (
    <div className="space-y-12">
      <section className="bg-blue-50/40 p-6 rounded-2xl border border-blue-100 relative overflow-hidden">
        <div className="absolute -right-4 -bottom-4 text-blue-100/50 rotate-12">
          <Factory size={120} />
        </div>
        <div className="relative z-10 leading-8 text-gray-700">
          <p className="text-base sm:text-lg">
            <strong className="text-blue-900 font-extrabold">{productName}</strong>
            &nbsp;(Standard:&nbsp;
            <span className="text-gray-900 font-bold">{standardText}</span>
            , Core material: <span className="text-blue-700 font-bold">{materialDisplay}</span>
            , Common specs: <span className="text-gray-900 font-bold">{modelText}</span>) is supplied in stock by{" "}
            <strong className="text-gray-900">{companyName}</strong>
            , a reliable steel supplier for construction and industry.
          </p>
          <p className="mt-4 text-sm text-gray-600">
            As a trusted steel supplier in the Tianjin market, we offer {productName}
            with excellent weldability, formability, and toughness. Our commitment:
            <strong> factory-direct delivery, full spec range, on-site inspection supported</strong>.
          </p>
        </div>
      </section>

      <section>
        <h4 className="font-bold text-gray-900 mb-6 text-lg flex items-center gap-2">
          <span className="w-1.5 h-6 bg-blue-600 rounded-full" />
          Key Advantages
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              title: "Precise Dimensions",
              desc: "Strict thickness tolerance control reduces steel consumption.",
              icon: <TrendingDown size={20} />,
            },
            {
              title: "Superior Surface",
              desc: "Smooth and clean surface finish, ready for downstream processing.",
              icon: <CheckCircle2 size={20} />,
            },
            {
              title: "Stable Properties",
              desc: "Consistent strength ensures structural safety and reliability.",
              icon: <Factory size={20} />,
            },
            { title: "Full Spec Range", desc: "In-stock for all common sizes, ready to ship.", icon: <Clock size={20} /> },
            {
              title: "Competitive Pricing",
              desc: "Direct mill supply eliminates middlemen for transparent quotes.",
              icon: <TrendingDown size={20} />,
            },
            {
              title: "Quality Assurance",
              desc: "Mill test certificates available; third-party inspection supported.",
              icon: <FileText size={20} />,
            },
          ].map((item, idx) => (
            <div
              key={idx}
              className="bg-white p-5 rounded-2xl border border-gray-100 hover:border-blue-300 hover:shadow-md transition-all group"
            >
              <div className="text-blue-600 mb-3 group-hover:scale-110 transition-transform">
                {item.icon}
              </div>
              <strong className="block text-gray-900 mb-2 text-base">{item.title}</strong>
              <span className="text-gray-500 text-xs leading-relaxed">{item.desc}</span>
            </div>
          ))}
        </div>
      </section>

      <p className="text-[10px] text-gray-400 text-center italic">
        * Steel prices fluctuate frequently. This information is for reference only. Final confirmation is subject to the contract.
      </p>
    </div>
  );
}
