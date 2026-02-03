"use client";

import { useCallback } from "react";
import { sendBehavior } from "@/utils/behavior";

export default function useSearchBehavior() {
  // 统一上报函数
  const report = useCallback(async (data: Record<string, unknown>) => {
    try {
      await sendBehavior(data);
    } catch (e) {
      console.warn("❌ search behavior report failed", e);
    }
  }, []);

  /**
   * 🔹 B1：搜索框输入行为
   */
  const trackSearchInput = useCallback(
    (keyword: string) => {
      if (!keyword.trim()) return;

      report({
        page: "/products",
        behavior: "search_input",
        detail: keyword,
        value: keyword.length, // 输入字数
      });
    },
    [report]
  );

  /**
   * 🔹 B2：搜索提交行为（按回车 / 点击按钮）
   */
  const trackSearchSubmit = useCallback(
    (keyword: string, category: string) => {
      if (!keyword.trim()) return;

      report({
        page: "/products",
        behavior: "search_submit",
        detail: keyword,
        value: keyword.length,
        // 额外信息方便以后分析
        extraCategory: category,
      });
    },
    [report]
  );

  return {
    trackSearchInput,
    trackSearchSubmit,
  };
}
