// src/components/About.tsx
"use client";
import React from "react";
import { motion } from "framer-motion";
import { useSiteSettings } from "@/hooks/useSiteSettings";

export default function About() {
  const { settings } = useSiteSettings();
  const companyName = settings?.company_name || settings?.site_name || "天津市钢信通商贸有限公司";
  const aboutText = (settings?.seo_desc || "").trim();
  const aboutLines = aboutText
    ? aboutText
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
    : [];

  return (
    <section className="relative w-full bg-white py-14">
      <div className="gxt-container">
        <motion.div
          className="grid grid-cols-1 gap-8 rounded-2xl border border-gray-900 bg-[linear-gradient(135deg,#0f172a,#111827_58%,#1f2937)] p-5 text-white shadow-[0_22px_60px_rgba(15,23,42,0.18)] md:grid-cols-[0.9fr_1.1fr] md:p-8"
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          viewport={{ once: true }}
        >
          {/* 左侧文字介绍 */}
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-yellow-300/25 bg-yellow-300/10 px-3 py-1 text-xs font-extrabold text-yellow-200">
              关于我们
            </div>
            <h2 className="mt-4 text-2xl font-extrabold tracking-normal text-white md:text-3xl">
              关于{companyName}
            </h2>
            {aboutLines.length > 0 ? (
              <div className="mt-5 space-y-4">
                {aboutLines.map((line, idx) => (
                  <p key={idx} className="text-[15px] leading-7 text-white/70 md:text-base">
                    {line}
                  </p>
                ))}
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <p className="text-[15px] leading-7 text-white/70 md:text-base">
                  {companyName}是一家专注于钢铁销售与加工配送的企业，主营方管、镀锌管、
                  角钢、槽钢、带钢等系列产品。公司依托天津大邱庄钢铁产业集群， 库存充足，发货高效。
                </p>
                <p className="text-[15px] leading-7 text-white/70 md:text-base">
                  我们致力于为客户提供“一站式钢材采购解决方案”，从选材、加工到运输全流程可追溯，
                  赢得众多客户信任。
                </p>
              </div>
            )}
          </div>

          {/* 右侧四宫格优势 */}
          <div className="grid grid-cols-2 gap-4">
            {[
              { title: "现货库存", desc: "5000+吨常备库存，规格齐全" },
              { title: "快速发货", desc: "天津大邱庄仓库直发，全国配送" },
              { title: "加工定制", desc: "支持切割、打孔、镀锌等工艺" },
              { title: "价格透明", desc: "每日行情更新，报价实时透明" },
            ].map((item, i) => (
              <motion.div
                key={i}
                className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 transition-all duration-300 hover:bg-white/[0.09]"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: i * 0.1 + 0.3, ease: "easeOut" }}
                viewport={{ once: true }}
              >
                <h3 className="mb-2 text-[15px] font-extrabold text-yellow-100 md:text-lg">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-white/58 md:text-base">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
