// src/app/api/site-settings/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function safeJsonParse<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function parseTextList(input: unknown): string[] {
  if (Array.isArray(input)) {
    return input
      .map((item) => String(item || "").trim())
      .filter(Boolean);
  }

  const raw = String(input || "").trim();
  if (!raw) return [];

  if (raw.startsWith("[")) {
    const parsed = safeJsonParse<unknown[]>(raw);
    if (parsed) return parseTextList(parsed);
  }

  return raw
    .split(/[\n,，、;；]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

// 小工具：按多个可能字段取值（防止以后字段名调整）
function pick<T = unknown>(obj: unknown, keys: string[], fallback: T) {
  if (!isRecord(obj)) return fallback;
  for (const k of keys) {
    const v = obj[k];
    if (v !== undefined && v !== null && v !== "") return v as T;
  }
  return fallback;
}

export async function GET() {
  try {
    const row = await prisma.sitesettings.findFirst({
      orderBy: [{ id: "desc" }],
    });

    if (!row) {
      return NextResponse.json({ ok: true, data: null }, { headers: NO_STORE_HEADERS });
    }

    // ✅ 兼容 HomeClient：settings.company_name / company_name_en
    // 同时做更稳的字段兜底（避免未来字段名变化导致前端取不到）
    const data = {
      ...row,
      company_name: pick(row, ["company_name", "site_name", "siteName"], null),
      company_name_en: pick(row, ["company_name_en", "site_name_en", "siteNameEn"], null),
      banner_title: pick(row, ["banner_title", "bannerTitle"], null),
      banner_subtitle: pick(row, ["banner_subtitle", "bannerSubtitle"], null),
      phone_list: parseTextList(pick(row, ["phone_list", "phone"], null)),
      wechat_qrcode_urls: parseTextList(
        pick(row, ["wechat_qrcode_urls", "wechat_qrcode_url"], null)
      ),
    };

    return NextResponse.json({ ok: true, data }, { headers: NO_STORE_HEADERS });
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "site-settings api error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
