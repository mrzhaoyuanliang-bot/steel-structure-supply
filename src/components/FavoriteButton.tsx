// src/components/FavoriteButton.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Heart } from "lucide-react";
import { toggleFavorite } from "@/lib/api";
import { sendBehavior } from "@/utils/behavior";

export type FavoriteButtonProps = {
  productId: number | string;

  // ✅ 必须传：后端统一快照行的真实 key（用于精准定位收藏）
  keyValue: string;

  specification?: string | null;
  thickness?: string | null;

  // ✅ 可选：初始状态（如果外部已知收藏状态）
  initial?: boolean;

  onNeedLogin: () => void;

  className?: string;
  size?: number;

  disabled?: boolean;

  // ✅ 新增：禁用组件内部的逐条 /api/favorites/check（首页用 batch 回填）
  noAutoCheck?: boolean;
};

export const PENDING_KEY = "pending_favorite";
type FavoriteResponse = {
  ok?: boolean;
  favorited?: boolean;
  needLogin?: boolean;
  status?: number;
  msg?: string;
};

export type PendingFavoritePayload = {
  productId: number;
  keyValue: string;
  next: string;
  specification?: string | null;
  thickness?: string | null;
  ts?: number;
};

export function setPendingFavorite(payload: {
  productId: number;
  keyValue: string;
  next: string;
  specification?: string | null;
  thickness?: string | null;
}) {
  try {
    const p: PendingFavoritePayload = { ...payload, ts: Date.now() };
    localStorage.setItem(PENDING_KEY, JSON.stringify(p));
  } catch {}
}

export function readPendingFavorite(): PendingFavoritePayload | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw || "{}") as PendingFavoritePayload;
    if (!p?.productId || !p?.keyValue) return null;
    return p;
  } catch {
    return null;
  }
}

export function clearPendingFavorite() {
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {}
}

async function fetchFavoriteExists(params: { key: string; productId: number }) {
  const usp = new URLSearchParams();
  usp.set("productId", String(params.productId || 0));
  usp.set("key", params.key);

  const r = await fetch(`/api/favorites/check?${usp.toString()}`, {
    cache: "no-store",
    credentials: "include",
  });

  if (r.status === 401) return { ok: true, favorited: false, needLogin: true };
  const d = await r.json().catch(() => ({}));
  return d as FavoriteResponse;
}

function fireFavoriteChanged() {
  try {
    window.dispatchEvent(new Event("gxt_favorite_changed"));
    window.dispatchEvent(new Event("favorites:changed"));
  } catch {}
}

export default function FavoriteButton(props: FavoriteButtonProps) {
  const {
    productId,
    keyValue,
    specification = null,
    thickness = null,
    initial = false,
    onNeedLogin,
    className = "",
    size = 24,
    disabled = false,
    noAutoCheck = false,
  } = props;

  const pid = useMemo(() => Number(productId || 0), [productId]);
  const k = useMemo(() => String(keyValue || "").trim(), [keyValue]);

  const [isFavorite, setIsFavorite] = useState(!!initial);
  const [loading, setLoading] = useState(false);
  const [checked, setChecked] = useState(false);

  // ✅ mount / key变化：回读一次收藏状态（首页可禁用）
  useEffect(() => {
    let alive = true;

    const run = async () => {
      setChecked(false);

      // ✅ 首页用 batch 回填，这里不再逐条请求
      if (noAutoCheck) {
        if (!alive) return;
        setIsFavorite(!!initial);
        setChecked(true);
        return;
      }

      if (!pid || !k) {
        if (!alive) return;
        setIsFavorite(!!initial);
        setChecked(true);
        return;
      }

      try {
        const d = await fetchFavoriteExists({ key: k, productId: pid });
        if (!alive) return;

        if (d?.ok) setIsFavorite(!!d.favorited);
        else setIsFavorite(!!initial);
      } catch {
        if (!alive) return;
        setIsFavorite(!!initial);
      } finally {
        if (!alive) return;
        setChecked(true);
      }
    };

    run();

    // ✅ 只有开启 autoCheck 才监听全局变化（否则首页由父组件刷新 batch）
    if (noAutoCheck) return () => void (alive = false);

    const onChanged = () => {
      run().catch(() => {});
    };

    window.addEventListener("gxt_favorite_changed", onChanged);
    window.addEventListener("favorites:changed", onChanged);

    return () => {
      alive = false;
      window.removeEventListener("gxt_favorite_changed", onChanged);
      window.removeEventListener("favorites:changed", onChanged);
    };
  }, [pid, k, noAutoCheck, initial]);

  const onToggle = async () => {
    if (disabled) return;
    if (loading) return;

    setLoading(true);

    try {
      if (!pid || !k) {
        console.warn("收藏缺少 productId/keyValue：", { pid, k });
        return;
      }

      const nextOn = !isFavorite;

      // ✅ 乐观更新
      setIsFavorite((v) => !v);

      const res = await toggleFavorite({
        productId: pid,
        key: k,
        on: nextOn,
        specification,
        thickness,
      });

      const resData = res as FavoriteResponse;
      if (resData?.status === 401 || resData?.needLogin) {
        // 回滚 + pending
        setIsFavorite((v) => !v);

        const next =
          typeof window !== "undefined"
            ? window.location.pathname + window.location.search + window.location.hash
            : "/";

        setPendingFavorite({
          productId: pid,
          keyValue: k,
          next,
          specification,
          thickness,
        });

        onNeedLogin?.();
        return;
      }

      if (resData?.ok) {
        setIsFavorite(!!resData?.favorited);
        if (nextOn && resData?.favorited) {
          sendBehavior({
            page: typeof window !== "undefined" ? window.location.pathname : "",
            behavior: "favorite",
            productId: pid,
            specification,
            detail: "收藏成功",
          }).catch(() => {});
        }
        fireFavoriteChanged();
      } else {
        setIsFavorite((v) => !v);
        console.warn("收藏失败：", resData?.msg);
      }
    } catch (e) {
      setIsFavorite((v) => !v);
      console.error("收藏接口异常：", e);
    } finally {
      setLoading(false);
    }
  };

  const title = disabled
    ? "缺少报价 key（后端未返回），为避免误收藏已禁用"
    : isFavorite
      ? "取消收藏"
      : "点击收藏";

  const iconFill = checked ? isFavorite : !!initial;

  return (
    <motion.button
      whileTap={{ scale: disabled ? 1 : 0.9 }}
      onClick={onToggle}
      disabled={loading || disabled}
      className={`relative p-1 transition-all ${
        disabled ? "opacity-40 cursor-not-allowed" : "hover:scale-110"
      } ${className}`}
      title={title}
    >
      <Heart
        className={`transition-colors duration-200 ${
          iconFill ? "text-red-500 fill-red-500" : "text-gray-400"
        } ${loading || disabled ? "opacity-60" : ""}`}
        style={{ width: size, height: size }}
      />

      {loading && !disabled && (
        <motion.span
          className="absolute inset-0 border-2 border-gray-300 rounded-full"
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        />
      )}
    </motion.button>
  );
}
