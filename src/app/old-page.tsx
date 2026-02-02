"use client";

import Image from "next/image";
import Link from "next/link";
import SectionTitle from "@/components/SectionTitle";
import TypingTagline from "@/components/TypingTagline";
import { motion } from "framer-motion";
import dynamic from "next/dynamic";
import { useState, useEffect } from "react";

// ✅ 动态懒加载 About 模块（带品牌骨架动画）
const AboutSkeleton = () => (
  <motion.div
    className="relative w-full h-[300px] flex items-center justify-center bg-gradient-to-r from-gray-100 via-gray-200 to-gray-100 animate-pulse rounded-xl overflow-hidden shadow-inner"
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    transition={{ duration: 0.5 }}
  >
    {/* 流光动画层 */}
    <motion.div
      className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent"
      animate={{ x: ["-100%", "100%"] }}
      transition={{
        repeat: Infinity,
        duration: 2.5,
        ease: "easeInOut",
      }}
    />

    {/* 品牌文字轮廓 */}
    <motion.h3
      className="text-3xl md:text-4xl font-bold text-gray-400 tracking-wide select-none"
      initial={{ opacity: 0.2 }}
      animate={{ opacity: [0.2, 0.6, 0.2] }}
      transition={{ repeat: Infinity, duration: 2.5 }}
    >
      Steel Xintong
    </motion.h3>
  </motion.div>
);

// 懒加载 About 模块 + 骨架占位
const AboutLazy = dynamic(() => import("@/components/About"), {
  ssr: false,
  loading: () => <AboutSkeleton />,
});

export default function Home() {
  const [news, setNews] = useState<
    { title?: string; date?: string; desc?: string }[]
  >([]);

  useEffect(() => {
    fetch("/logs/unified-news.json", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => setNews(data.slice(0, 6) || []))
      .catch(() => setNews([]));
  }, []);
  return (
    <motion.main
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 1.2, ease: "easeOut" }}
      className="min-h-screen bg-gray-50 overflow-hidden"
    >
      {/* ===== 顶部横幅 ===== */}
      <motion.section
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.4 }}
        className="relative min-h-[420px] flex items-center justify-center text-center text-white"
        style={{
          backgroundImage: "url('/images/banner.webp')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        {/* 黑色半透明遮罩 */}
        <div className="absolute inset-0 bg-black opacity-40"></div>

        {/* 横幅文字与按钮 */}
        <div className="relative z-10 max-w-3xl">
          {/* 品牌动画标题 */}
          <motion.h1
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1 }}
            className="text-5xl md:text-6xl font-extrabold gradient-text tracking-widest mb-4 select-none"
          >
            Steel Xintong
          </motion.h1>

          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 1 }}
            className="text-4xl font-bold mb-4"
          >
            专业的钢材信息与报价平台
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 1 }}
            className="text-lg mb-8"
          >
            方管 · 带钢 · 角钢 · 槽钢 · H型钢
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7, duration: 1 }}
            className="space-x-4"
          >
            <Link href="/products">
              <button className="bg-white text-blue-600 px-6 py-2 rounded shadow hover:bg-gray-100 transition">
                查看产品
              </button>
            </Link>
            <Link href="/prices">
              <button className="bg-yellow-400 text-black px-6 py-2 rounded shadow hover:bg-yellow-300 transition">
                价格查询
              </button>
            </Link>
          </motion.div>

          {/* ✅ 打字机字幕 */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.2, duration: 1.2 }}
            className="mt-8 md:mt-12 text-center"
          >
            <TypingTagline
              phrases={[
                "方管 · 带钢 · 角钢 · 槽钢 — 规格齐全 / 库存充足",
                "天津大邱庄仓储 · 当天发货 · 一站式采购",
                "支持定尺加工 · 表面处理 · 镀锌 / 喷漆 / 打包",
              ]}
            />
          </motion.div>
        </div>
      </motion.section>

      {/* ===== 产品展示区 ===== */}
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 1.2 }}
        viewport={{ once: true }}
      >
        <SectionTitle title="产品展示" className="mt-12" />
        <section className="max-w-7xl mx-auto px-4 py-10 grid grid-cols-2 md:grid-cols-4 gap-6">
          {[
            { id: "fangguan", name: "方管", image: "/images/products/fangguan/main.webp" },
            {
              id: "duxinfangguan",
              name: "镀锌方管",
              image: "/images/products/duxinfangguan/main.webp",
            },
            { id: "duxinguan", name: "镀锌管", image: "/images/products/duxinguan/main.webp" },
            { id: "jiaogang", name: "角钢", image: "/images/products/jiaogang/main.webp" },
            {
              id: "duxinjiaogang",
              name: "镀锌角钢",
              image: "/images/products/duxinjiaogang/main.webp",
            },
            { id: "caogang", name: "槽钢", image: "/images/products/caogang/main.webp" },
            {
              id: "duxincaogang",
              name: "镀锌槽钢",
              image: "/images/products/duxincaogang/main.webp",
            },
            {
              id: "rezhadaigang",
              name: "热轧带钢",
              image: "/images/products/rezhadaigang/main.webp",
            },
          ].map((item) => (
            <Link key={item.id} href={`/products/${item.id}`}>
              <div className="bg-white rounded-lg overflow-hidden shadow hover:shadow-xl transition duration-300 cursor-pointer group">
                <Image
                  src={item.image}
                  alt={item.name}
                  width={400}
                  height={300}
                  className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy" // ✅ 懒加载
                  placeholder="blur" // ✅ 模糊过渡
                  blurDataURL="/images/placeholder.webp" // ✅ 占位图
                />
                <p className="text-center py-3 text-lg font-semibold group-hover:text-blue-600 transition">
                  {item.name}
                </p>
              </div>
            </Link>
          ))}
        </section>
      </motion.div>

      {/* ===== 热门推荐区 ===== */}
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 1.2 }}
        viewport={{ once: true }}
      >
        <SectionTitle title="热门推荐产品" />
        <section className="max-w-7xl mx-auto px-4 pb-16 grid md:grid-cols-3 gap-8">
          {[
            {
              id: "duxinfangguan",
              name: "镀锌方管",
              desc: "出货量最大 · 常规规格库存充足",
              img: "/images/products/duxinfangguan/main.webp",
            },
            {
              id: "jiaogang",
              name: "角钢",
              desc: "厂家直供 · 支持定尺加工",
              img: "/images/products/jiaogang/main.webp",
            },
            {
              id: "rezhadaigang",
              name: "热轧带钢",
              desc: "每日价格更新 · 可分条开平",
              img: "/images/products/rezhadaigang/main.webp",
            },
          ].map((item) => (
            <Link
              key={item.id}
              href={`/products/${item.id}`}
              className="group bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-lg transition duration-300 cursor-pointer block"
            >
              <div className="relative aspect-[16/9] overflow-hidden">
                <Image
                  src={item.img}
                  alt={item.name}
                  fill
                  loading="lazy"
                  placeholder="blur"
                  blurDataURL="/images/placeholder.webp"
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="p-5 text-center">
                <h3 className="text-xl font-semibold mb-2 group-hover:text-blue-600 transition">
                  {item.name}
                </h3>
                <p className="text-gray-600 text-sm leading-relaxed">{item.desc}</p>
              </div>
            </Link>
          ))}
        </section>
      </motion.div>
      {/* ======= 最新资讯区（自动加载） ======= */}
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 1.2 }}
        viewport={{ once: true }}
      >
        <SectionTitle title="钢铁资讯 · 最新动态" />

        <section className="max-w-6xl mx-auto px-4 py-10 grid md:grid-cols-3 gap-6">
          {news.length > 0 ? (
            news.slice(0, 3).map((item, idx: number) => (
              <Link
                key={idx}
                href="/news"
                className="group bg-white rounded-xl shadow-sm hover:shadow-lg p-6 transition duration-300"
              >
                <h3 className="text-lg font-semibold mb-2 text-gray-900 group-hover:text-blue-600 transition">
                  {item.title}
                </h3>
                <p className="text-gray-500 text-sm mb-2">{item.date}</p>
                <p className="text-gray-700 text-sm leading-relaxed line-clamp-3">
                  {item.desc || "暂无摘要"}
                </p>
                <span className="text-yellow-600 mt-4 inline-block font-medium group-hover:underline">
                  阅读更多 →
                </span>
              </Link>
            ))
          ) : (
            <p className="text-center text-gray-500 col-span-3">暂无最新资讯，请稍候更新。</p>
          )}
        </section>
      </motion.div>

      {/* ===== 关于钢信通 ===== */}
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 1.2 }}
        viewport={{ once: true }}
      >
        <AboutLazy />
      </motion.div>
    </motion.main>
  );
}
