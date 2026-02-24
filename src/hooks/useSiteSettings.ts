// src/hooks/useSiteSettings.ts
"use client";

import { useEffect, useState } from "react";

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
};

function normalizeLocalUrl(u?: string | null) {
  const raw = String(u || "").trim();
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  const withSlash = raw.startsWith("/") ? raw : `/${raw}`;
  return withSlash.replace(/\/{2,}/g, "/");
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
            setSettings({
              ...data,
              logo_url: normalizeLocalUrl(data.logo_url),
              wechat_qrcode_url: normalizeLocalUrl(data.wechat_qrcode_url),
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
