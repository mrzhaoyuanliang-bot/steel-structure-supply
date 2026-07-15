// src/components/About.tsx
"use client";
import React from "react";
import { motion } from "framer-motion";
import { useSiteSettings } from "@/hooks/useSiteSettings";

export default function About() {
  const { settings } = useSiteSettings();
  const companyName =
    settings?.company_name_en ||
    settings?.site_name_en ||
    settings?.company_name ||
    settings?.site_name ||
    "GXT Steel Hub";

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
              About Us
            </div>
            <h2 className="mt-4 text-2xl font-extrabold tracking-normal text-white md:text-3xl">
              {companyName}
            </h2>
            <div className="mt-5 space-y-4">
                <p className="text-[15px] leading-7 text-white/70 md:text-base">
                  {companyName} specializes in the supply, processing, and distribution of steel
                  products including square tubes, galvanized pipes, angles, channels, and strip
                  steel. We review each inquiry against the requested specification, quantity,
                  packing, and delivery requirements.
                </p>
                <p className="text-[15px] leading-7 text-white/70 md:text-base">
                  Our service covers specification matching, sourcing coordination, selected
                  processing support, documentation communication, and delivery coordination.
                </p>
            </div>
          </div>

          {/* 右侧四宫格优势 */}
          <div className="grid grid-cols-2 gap-4">
            {[
              { title: "Product Sourcing", desc: "Strip, pipe and profile steel matched to your requested specification" },
              { title: "Delivery Coordination", desc: "Packing and delivery details confirmed with each quotation" },
              { title: "Custom Processing", desc: "Slitting, cutting, punching, galvanizing & more available" },
              { title: "Competitive Sourcing", desc: "Mill & stock sourcing with market-aligned, RFQ-based pricing" },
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
