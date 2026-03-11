// src/hooks/useSiteSettings.ts
"use client";

import { useEffect, useState } from "react";

function normalizeLocalUrl(u?: string | null) {
  const raw = String(u || "").trim();
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  const withSlash = raw.startsWith("/") ? raw : `/${raw}`;
  return withSlash.replace(/\/{2,}/g, "/");
}

function safeJsonParse<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function normalizeTextList(input: unknown): string[] {
  if (Array.isArray(input)) {
    return input
      .map((item) => String(item || "").trim())
      .filter(Boolean);
  }

  const raw = String(input || "").trim();
  if (!raw) return [];

  if (raw.startsWith("[")) {
    const parsed = safeJsonParse<unknown[]>(raw);
    if (parsed) return normalizeTextList(parsed);
  }

  return raw
    .split(/[\n,，、;；]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeUrlList(input: unknown): string[] {
  return normalizeTextList(input)
    .map((item) => normalizeLocalUrl(item))
    .filter((item): item is string => Boolean(item));
}

export type SiteSettings = {
  company_name?: string | null;
  company_name_en?: string | null;
  site_name?: string | null;
  site_name_en?: string | null;
  banner_title?: string | null;
  banner_subtitle?: string | null;
  bannerTitle?: string | null;
  bannerSubtitle?: string | null;
  slogan?: string | null;
  logo_url?: string | null;
  wechat_qrcode_url?: string | null;
  phone?: string | null;
  email?: string | null;
  seo_desc?: string | null;
  phone_list?: string[];
  wechat_qrcode_urls?: string[];
};

export function parsePhoneList(input?: string | string[] | null) {
  return normalizeTextList(input);
}

export function parseWechatQrList(input?: string | string[] | null) {
  return normalizeUrlList(input);
}

export function formatPhoneDisplay(phone: string) {
  const compact = String(phone || "").replace(/\s+/g, "");
  if (/^\d{11}$/.test(compact)) {
    return compact.replace(/(\d{3})(\d{4})(\d{4})/, "$1 $2 $3");
  }
  return String(phone || "").trim();
}

export function useSiteSettings() {
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/site-settings", { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!alive) return;
        if (json?.ok) {
          const data = json.data || null;
          if (!data) {
            setSettings(null);
          } else {
            const phoneList = parsePhoneList(data.phone_list || data.phone);
            const qrList = parseWechatQrList(data.wechat_qrcode_urls || data.wechat_qrcode_url);
            setSettings({
              ...data,
              logo_url: normalizeLocalUrl(data.logo_url),
              wechat_qrcode_url: qrList[0] || normalizeLocalUrl(data.wechat_qrcode_url),
              phone: phoneList[0] || String(data.phone || "").trim() || null,
              phone_list: phoneList,
              wechat_qrcode_urls: qrList,
            });
          }
        } else {
          setSettings(null);
        }
      } catch {
        if (alive) setSettings(null);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return { settings, loading };
}
