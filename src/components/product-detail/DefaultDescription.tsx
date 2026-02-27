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
  const companyName =
    settings?.company_name || settings?.site_name || "天津市钢信通商贸有限公司";
  const record =
    product && typeof product === "object" ? (product as Record<string, unknown>) : {};
  const productName = String(record.name || "");
  const standardText = String(record.standard || "GB/T 国标");
  return (
    <div className="space-y-12">
      <section className="bg-blue-50/40 p-6 rounded-2xl border border-blue-100 relative overflow-hidden">
        <div className="absolute -right-4 -bottom-4 text-blue-100/50 rotate-12">
          <Factory size={120} />
        </div>
        <div className="relative z-10 leading-8 text-gray-700">
          <p className="text-base sm:text-lg">
            <strong className="text-blue-900 font-extrabold">{productName}</strong>
            （执行标准：
            <span className="text-gray-900 font-bold">{standardText}</span>
            ，核心材质：<span className="text-blue-700 font-bold">{materialDisplay}</span>
            ，常用规格：<span className="text-gray-900 font-bold">{modelText}</span>）是由{" "}
            <strong className="text-gray-900">{companyName}</strong>{" "}
            长期现货供应的高质量建筑与工业用钢。
          </p>
          <p className="mt-4 text-sm text-gray-600">
            作为天津钢材市场的优质供应商，我们提供的{productName}
            具有优异的焊接性、塑性和韧性。我们承诺：
            <strong>厂家直发、规格齐全、支持实地看货</strong>。
          </p>
        </div>
      </section>

      <section>
        <h4 className="font-bold text-gray-900 mb-6 text-lg flex items-center gap-2">
          <span className="w-1.5 h-6 bg-blue-600 rounded-full" />
          产品核心竞争力 / Key Advantages
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              title: "尺寸精度极高",
              desc: "厚度负差控制更稳，降低用钢成本。",
              icon: <TrendingDown size={20} />,
            },
            {
              title: "表面质量优良",
              desc: "表面平整光洁，适合后续处理。",
              icon: <CheckCircle2 size={20} />,
            },
            {
              title: "物理性能稳定",
              desc: "强度一致性高，保障结构安全。",
              icon: <Factory size={20} />,
            },
            { title: "全规格现货", desc: "覆盖常用规格，供货更及时。", icon: <Clock size={20} /> },
            {
              title: "直供价格优势",
              desc: "减少中间环节，报价更透明。",
              icon: <TrendingDown size={20} />,
            },
            {
              title: "完善质保体系",
              desc: "可提供材质单，支持检测。",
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
        * 注：钢材行情波动频繁，以上内容仅供参考，最终以合同确认为准。
      </p>
    </div>
  );
}
