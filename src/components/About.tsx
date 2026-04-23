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
    <section className="relative w-full bg-gradient-to-b from-white via-gray-50 to-gray-100 border-t border-gray-200 shadow-[inset_0_8px_8px_-8px_rgba(0,0,0,0.08)]">
      {/* ✅ 用容器控制高度，不吃父级的 min-h / flex 居中 */}
      <div className="max-w-[1260px] mx-auto px-6 py-14 md:py-20">
        {/* ===== 标题部分 ===== */}
        <motion.div
          className="text-center mb-10"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          viewport={{ once: true }}
        >
          <div className="flex items-center justify-center gap-3">
            <motion.span
              className="block h-6 bg-yellow-400 rounded-full"
              initial={{ width: 0 }}
              whileInView={{ width: 6 }}
              transition={{ duration: 0.6, ease: "easeOut" }}
              viewport={{ once: true }}
            />
            <h2 className="text-2xl md:text-3xl font-bold text-gray-900">关于{companyName}</h2>
          </div>
        </motion.div>

        {/* ===== 主体内容区 ===== */}
        <motion.div
          className="grid grid-cols-1 md:grid-cols-2 gap-10 items-start"
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          viewport={{ once: true }}
        >
          {/* 左侧文字介绍 */}
          <div>
            {aboutLines.length > 0 ? (
              aboutLines.map((line, idx) => (
                <p
                  key={idx}
                  className={[
                    "text-gray-700 leading-relaxed text-[15px] md:text-base",
                    idx === 0 ? "mb-5" : "",
                  ].join(" ")}
                >
                  {line}
                </p>
              ))
            ) : (
              <>
                <p className="text-gray-700 leading-relaxed mb-5 text-[15px] md:text-base">
                  {companyName}是一家专注于钢铁销售与加工配送的企业，主营方管、镀锌管、
                  角钢、槽钢、带钢等系列产品。公司依托天津大邱庄钢铁产业集群， 库存充足，发货高效。
                </p>
                <p className="text-gray-700 leading-relaxed text-[15px] md:text-base">
                  我们致力于为客户提供“一站式钢材采购解决方案”，从选材、加工到运输全流程可追溯，
                  赢得众多客户信任。
                </p>
              </>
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
                className="border border-gray-200 bg-white rounded-xl shadow-sm hover:shadow-md p-5 transition-all duration-300"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: i * 0.1 + 0.3, ease: "easeOut" }}
                viewport={{ once: true }}
              >
                <h3 className="text-gray-900 font-semibold mb-2 text-[15px] md:text-lg">
                  {item.title}
                </h3>
                <p className="text-gray-600 text-sm md:text-base leading-relaxed">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
