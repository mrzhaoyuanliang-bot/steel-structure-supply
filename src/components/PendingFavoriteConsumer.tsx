// src/components/PendingFavoriteConsumer.tsx
"use client";

import { useEffect, useState } from "react";
import { toggleFavorite } from "@/lib/api";
import { clearPendingFavorite, readPendingFavorite } from "@/components/FavoriteButton";

function useAuthMe() {
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    let alive = true;

    const check = async () => {
      try {
        const r = await fetch("/api/auth/me", { credentials: "include", cache: "no-store" });
        if (r.status === 401) {
          if (!alive) return;
          setLoggedIn(false);
          return;
        }
        const d = (await r.json().catch(() => ({}))) as unknown;
        const record =
          typeof d === "object" && d !== null ? (d as Record<string, unknown>) : null;
        if (!alive) return;
        setLoggedIn(!!record?.loggedIn);
      } catch {
        if (!alive) return;
        setLoggedIn(false);
      }
    };

    check();

    const onVis = () => {
      if (document.visibilityState === "visible") check();
    };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", onVis);

    // 兼容你项目里可能派发的事件
    const onLogin = () => check();
    window.addEventListener("gxt_login", onLogin);
    window.addEventListener("gxt_logout", onLogin);

    const onStorage = (e: StorageEvent) => {
      if (e.key === "gxt_user_login" || e.key === "gxt_user_logout") check();
    };
    window.addEventListener("storage", onStorage);

    return () => {
      alive = false;
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("gxt_login", onLogin);
      window.removeEventListener("gxt_logout", onLogin);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return { loggedIn };
}

/**
 * ✅ 登录后自动补收藏（pending_favorite）
 * - 只要你在任意页面 401 收藏 → 跳转登录 → 登录成功
 * - 回到站内后，这个组件会自动把那一次收藏补上
 */
export default function PendingFavoriteConsumer() {
  const { loggedIn } = useAuthMe();

  useEffect(() => {
    if (!loggedIn) return;

    let alive = true;

    (async () => {
      const p = readPendingFavorite();
      if (!p) return;

      // 避免异常 payload 卡死
      const pid = Number(p.productId || 0);
      const k = String(p.keyValue || "").trim();
      if (!pid || !k) {
        clearPendingFavorite();
        return;
      }

      try {
        const res = await toggleFavorite({
          productId: pid,
          key: k,
          on: true,
          specification: p.specification ?? null,
          thickness: p.thickness ?? null,
        });

        // 成功/失败都清掉，避免无限重试（你需要保留重试再加逻辑）
        if (!alive) return;
        clearPendingFavorite();

        // 如果需要：补完收藏后跳回原页面
        if (p.next) {
          // 防止死循环：如果当前已经在 next，就不跳
          const cur = window.location.pathname + window.location.search + window.location.hash;
          if (cur !== p.next) window.location.href = p.next;
        }

        // 你如果希望同步刷新收藏列表，可以派发事件
        const resData =
          typeof res === "object" && res !== null ? (res as Record<string, unknown>) : null;
        if (resData?.ok) {
          window.dispatchEvent(new CustomEvent("gxt_favorite_changed"));
        }
      } catch {
        if (!alive) return;
        clearPendingFavorite();
      }
    })();

    return () => {
      alive = false;
    };
  }, [loggedIn]);

  return null;
}
