// src/hooks/useUserBehavior.ts
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { useAiContext } from "@/providers/AIContextProvider";
import { sendBehavior } from "@/utils/behavior";

/* 🟦 统一行为类型定义 */
type ContextShape = {
  pathname?: string;
  prevPathname?: string;
  page?: string;
  productId?: number;
  keyword?: string;

  viewTime?: number;
  scrollPercent?: number;
  clickedCTA?: boolean;

  userIntent?: unknown;
};

export default function useUserBehavior() {
  const { context, setContext } = useAiContext() as {
    context: ContextShape;
    setContext: Dispatch<SetStateAction<ContextShape>>;
  };
  const [viewTime, setViewTime] = useState(0);
  const contextRef = useRef<ContextShape>(context);

  // ✅ 避免 scroll 事件疯狂上报：改为阈值上报（25/50/75/100）
  const lastScrollBucketRef = useRef<number>(0);
  const lastContextScrollRef = useRef<number>(-1);
  const lastStayReportRef = useRef(0);
  const lastContextViewTimeRef = useRef(-1);

  // ✅ 永不抛错的 fetch（关键修复：解决 Failed to fetch 直接炸页面）
  const safePost = useMemo(() => {
    return (payload: Record<string, unknown>) => {
      sendBehavior(payload, { keepalive: true }).catch(() => {
        // 永远吞掉：不能影响 UI
      });
    };
  }, []);

  useEffect(() => {
    contextRef.current = context;
  }, [context]);

  /* -------------------------------
   * ① 页面停留时间统计（秒）
   * ------------------------------- */
  useEffect(() => {
    const timer = setInterval(() => {
      setViewTime((v) => v + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  /* --------------------------------
   * ② 滚动行为（记录滚动比例）
   * -------------------------------- */
  useEffect(() => {
    function onScroll() {
      const max = document.body.scrollHeight - window.innerHeight;
      const percent = max > 0 ? (window.scrollY / max) * 100 : 0;
      const scrollValue = Math.max(0, Math.min(100, Math.floor(percent)));

      if (
        Math.abs(scrollValue - lastContextScrollRef.current) >= 5 ||
        scrollValue === 0 ||
        scrollValue === 100
      ) {
        lastContextScrollRef.current = scrollValue;
        setContext((prev) => ({
          ...prev,
          scrollPercent: scrollValue,
        }));
      }

      const bucket =
        scrollValue >= 100
          ? 100
          : scrollValue >= 75
            ? 75
            : scrollValue >= 50
              ? 50
              : scrollValue >= 25
                ? 25
                : 0;
      if (bucket > 0 && bucket !== lastScrollBucketRef.current) {
        lastScrollBucketRef.current = bucket;
        safePost({
          page: window.location.pathname,
          behavior: "scroll",
          value: bucket,
        });
      }
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [setContext, safePost]);

  /* --------------------------------
   * ③ 点击行为（查看产品/价格查询）
   * -------------------------------- */
  useEffect(() => {
    function onClick(e: MouseEvent) {
      const target = e.target instanceof HTMLElement ? e.target : null;
      const text = target?.innerText || "";
      if (!text) return;

      if (text.includes("查看产品") || text.includes("价格查询")) {
        setContext((prev) => ({
          ...prev,
          clickedCTA: true,
        }));

        safePost({
          page: window.location.pathname,
          behavior: "click_cta",
          detail: text,
        });
      }
    }

    window.addEventListener("click", onClick);
    return () => window.removeEventListener("click", onClick);
  }, [setContext, safePost]);

  /* --------------------------------
   * ④ 页面停留时间上报
   *   ✅ 改成每 5 秒上报一次，避免 1s 打爆接口
   * -------------------------------- */
  useEffect(() => {
    if (viewTime <= 1 || (viewTime % 5 === 0 && viewTime !== lastContextViewTimeRef.current)) {
      lastContextViewTimeRef.current = viewTime;
      setContext((prev) => ({
        ...prev,
        viewTime,
      }));
    }

    const now = Date.now();
    if (now - lastStayReportRef.current < 5000) return;
    lastStayReportRef.current = now;

    safePost({
      page: window.location.pathname,
      behavior: "stay_time",
      value: viewTime,
    });
  }, [viewTime, setContext, safePost]);

  /* --------------------------------
   * ⑤ 每 5 秒上报一次完整行为上下文
   * -------------------------------- */
  useEffect(() => {
    const timer = setInterval(() => {
      const snapshot = contextRef.current;
      if (!snapshot) return;
      safePost({
        page: window.location.pathname,
        behavior: "full_context",
        detail: JSON.stringify(snapshot),
        value: snapshot.viewTime || 0,
      });
    }, 15000);

    return () => clearInterval(timer);
  }, [safePost]);
}
