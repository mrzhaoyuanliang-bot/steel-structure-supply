// src/hooks/useViewTimeTracker.ts
"use client";

import { useEffect, useRef } from "react";
import { sendBehavior } from "@/utils/behavior";

/**
 * 页面停留时长埋点（落到 /api/behavior）
 * - hidden / pagehide / beforeunload 触发（避免滚动狂发）
 * - minDurationMs 过滤（防刷库）
 */
export default function useViewTimeTracker(
  productId: number,
  opts?: {
    productName?: string;
    specification?: string;
    sourcePage?: string; // home / product_detail
    minDurationMs?: number; // 少于这个时间不报
  }
) {
  const startRef = useRef<number>(Date.now());
  const sentRef = useRef<boolean>(false);

  // ✅ 解构成稳定值，避免 effect 因 opts 引用变化反复重置
  const productName = opts?.productName;
  const specification = opts?.specification;
  const sourcePage = opts?.sourcePage;
  const minDurationMs = Math.max(0, opts?.minDurationMs ?? 1500);

  useEffect(() => {
    startRef.current = Date.now();
    sentRef.current = false;

    const postOnce = (reason: "visibility" | "pagehide" | "beforeunload") => {
      const now = Date.now();
      const durationMs = Math.max(0, now - startRef.current);

      if (durationMs < minDurationMs) return;

      const url = "/api/behavior";

      const path = typeof location !== "undefined" ? location.pathname : "";
      const href = typeof location !== "undefined" ? location.href : "";
      const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";

      sendBehavior(
        {
        page: sourcePage || path || "unknown",
        behavior: "view_time",
        detail: reason,
        value: durationMs,
        duration: durationMs,
        productId: Number(productId || 0),
        productName,
        specification,
        sourceUrl: href,
        ua,
        ts: now,
        },
        { useBeacon: true, keepalive: true }
      );
    };

    const fire = (reason: "visibility" | "pagehide" | "beforeunload") => {
      if (sentRef.current) return;
      sentRef.current = true;
      postOnce(reason);
    };

    const onVisibility = () => {
      try {
        if (document.visibilityState === "hidden") fire("visibility");
      } catch {}
    };

    // ✅ iOS/Safari 对 beforeunload 不稳定，pagehide 更靠谱
    const onPageHide = () => {
      try {
        fire("pagehide");
      } catch {}
    };

    const onBeforeUnload = () => {
      try {
        fire("beforeunload");
      } catch {}
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [productId, productName, specification, sourcePage, minDurationMs]);
}
