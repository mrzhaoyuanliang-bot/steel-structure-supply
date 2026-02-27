"use client";

import { useEffect, useState, useRef } from "react";
import { useAiContext } from "@/providers/AIContextProvider";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";

/* 打字机效果 */
function useTypewriter(text: string, speed = 25) {
  const [out, setOut] = useState("");

  useEffect(() => {
    if (!text) return;

    let i = 0;
    setOut("");

    const timer = setInterval(() => {
      setOut(text.slice(0, i));
      i++;
      if (i > text.length) clearInterval(timer);
    }, speed);

    return () => clearInterval(timer);
  }, [text, speed]);

  return out;
}

export default function AiSmartHint() {
  return null; // ✅ 直接禁用右上角提示
  const { context } = useAiContext();
  const [hint, setHint] = useState<string | null>(null);

  const lastPage = useRef<string | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enterTime = useRef<number>(Date.now());
  const lastShown = useRef<number>(0);

  const SHOW_TIME = 6000;
  const COOLDOWN = 2000;

  /* 页面切换时：清空并重计时 */
  useEffect(() => {
    const pathname = typeof context?.pathname === "string" ? context.pathname : null;
    if (!pathname) return;

    if (pathname !== lastPage.current) {
      lastPage.current = pathname;
      setHint(null);
      enterTime.current = Date.now();
      lastShown.current = 0;
    }
  }, [context?.pathname]);

  /* ⭐ 智能提示逻辑（升级） */
  useEffect(() => {
    if (!context) return;

    const page = context.page || "unknown";
    const now = Date.now();
    const stay = (now - enterTime.current) / 1000;

    let text: string | null = null;

    /* ============================================================
     * ① 产品详情页
     * ============================================================ */
    if (page === "product-detail") {
      if (stay > 10) {
        text = `你已经查看这款【${context.productName || "产品"}】一会儿了，需要我帮你比厂家价格吗？`;
      } else {
        text = `你正在查看【${context.productName || "产品"}】，需要我帮你查今日价格吗？`;
      }
    } else if (page === "product-list") {
      /* ============================================================
       * ② 产品列表页
       * ============================================================ */
      if (stay > 12) text = "你在对比产品吗？我可以帮你比价格和材质。";
      else text = "如需查价或对比产品，随时叫我。";
    } else if (page === "search") {
      /* ============================================================
       * ③ 搜索页
       * ============================================================ */
      if (stay > 8) {
        text = `你正在搜索【${context.keyword || ""}】，需要我帮你查今日行情吗？`;
      } else {
        text = `你正在搜索【${context.keyword || ""}】，要查今日价格吗？`;
      }
    } else if (page === "favorites") {
      /* ============================================================
       * ④ 收藏页
       * ============================================================ */
      text =
        stay > 8
          ? "你收藏的产品我已记录，要不要帮你生成今日报价对比？"
          : "我可以帮你对比收藏的产品今日价格。";
    } else if (page === "news") {
      /* ============================================================
       * ⑤ 新闻页
       * ============================================================ */
      text = stay > 6 ? "我可以帮你总结今日钢材行情重点。" : "我可以帮你解读今日钢材行情。";
    } else if (page === "prices") {
      /* ============================================================
       * ⑥ 价格页
       * ============================================================ */
      text =
        stay > 10
          ? "输入品种，我可以帮你查厂家价格和含税价。"
          : "告诉我品种，我帮你查今日含税 / 不含税价格。";
    } else if (page === "contact") {
      /* ============================================================
       * ⑦ 联系我们
       * ============================================================ */
      text = "如需查价格，我可以立即查给你。";
    } else if (page === "home") {
      /* ============================================================
       * ⑧ 首页
       * ============================================================ */
      text =
        stay > 8
          ? "如果需要，我可以帮你快速查询今天热门品种价格。"
          : "欢迎光临～ 报价已更新，建议收藏本站 😊";
    } else
      /* ============================================================
       * ⑨ 其他页面则不提示
       * ============================================================ */
      text = null;

    if (!text) return;

    /* 冷却：避免重复弹出 */
    if (now - lastShown.current < COOLDOWN) return;

    setHint(text);
    lastShown.current = now;

    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setHint(null), SHOW_TIME);
  }, [context]);

  const typed = useTypewriter(hint || "");

  if (!hint) return null;

  return (
    <AnimatePresence>
      <motion.div
        key="ai-hint"
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.3 }}
        className="
          fixed top-[90px] right-6 z-[9999]
          bg-white border border-gray-200 shadow-xl
          rounded-xl px-4 py-3 text-sm text-gray-800
          max-w-[260px]
        "
      >
        <div className="relative pr-5">
          {typed}
          <button
            onClick={() => setHint(null)}
            className="absolute -top-1 -right-1 text-gray-400 hover:text-gray-600"
          >
            <X size={14} />
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
