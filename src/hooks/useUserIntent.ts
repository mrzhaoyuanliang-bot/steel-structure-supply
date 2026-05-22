"use client";

import { useEffect, useRef } from "react";
import type { Dispatch, SetStateAction } from "react";
import { useAiContext } from "@/providers/AIContextProvider";

export default function useUserIntent() {
  const { context, setContext } = useAiContext() as {
    context: { page?: string; productId?: string | number; userIntent?: unknown } | null;
    setContext: Dispatch<SetStateAction<Record<string, unknown>>>;
  };
  const stayTimer = useRef<NodeJS.Timeout | null>(null);
  const startTime = useRef<number>(0);

  // ----------------------------
  // ① 页面停留时间判断（购买意向）
  // ----------------------------
  useEffect(() => {
    startTime.current = Date.now();

    stayTimer.current = setInterval(() => {
      const seconds = Math.floor((Date.now() - startTime.current) / 1000);

      setContext((prev) => ({
        ...prev,
        userIntent: {
          ...(typeof prev.userIntent === "object" && prev.userIntent ? prev.userIntent : {}),
          viewTime: seconds,
          likelyToBuy: seconds > 15,
        },
      }));
    }, 2000);

    return () => {
      if (stayTimer.current) clearInterval(stayTimer.current);
    };
  }, [context?.page, setContext]);

  // ----------------------------
  // ② 用户是否在频繁切换产品（对比）
  // ----------------------------
  useEffect(() => {
    if (context?.page === "product-detail") {
      setContext((prev) => ({
        ...prev,
        userIntent: {
          ...(typeof prev.userIntent === "object" && prev.userIntent ? prev.userIntent : {}),
          comparing: true,
        },
      }));
    }
  }, [context?.productId, context?.page, setContext]);

  // ----------------------------
  // ③ 检测是否快速滚动（找价格）
  // ----------------------------
  useEffect(() => {
    let lastPos = window.scrollY;

    const handler = () => {
      const delta = Math.abs(window.scrollY - lastPos);

      if (delta > 300) {
        setContext((prev) => ({
          ...prev,
          userIntent: {
            ...(typeof prev.userIntent === "object" && prev.userIntent ? prev.userIntent : {}),
            checkingPrice: true,
          },
        }));
      }

      lastPos = window.scrollY;
    };

    window.addEventListener("scroll", handler);
    return () => window.removeEventListener("scroll", handler);
  }, [setContext]);
}
