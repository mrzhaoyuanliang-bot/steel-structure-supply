// src/app/api/behavior/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isBotUserAgent } from "@/lib/botDetection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function pickFirstIp(raw: string | null) {
  if (!raw) return "unknown";
  // x-forwarded-for: "client, proxy1, proxy2"
  return raw.split(",")[0]?.trim() || "unknown";
}

function toNumberOrNull(v: unknown) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toStringOrNull(v: unknown) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s ? s : null;
}

function minuteKey() {
  const d = new Date();
  d.setSeconds(0, 0);
  return d.toISOString().slice(0, 16);
}

function buildRateKey(
  ip: string,
  userId: string,
  behavior: string,
  page: string,
  productId: unknown
) {
  const pid = productId ?? "";
  return `${minuteKey()}|${ip}|${userId}|${behavior}|${page}|${pid}`;
}

type RateEntry = { count: number; ts: number };
const rateMap = new Map<string, RateEntry>();
const RATE_TTL_MS = 2 * 60 * 1000;

function cleanupRateMap(now: number) {
  for (const [k, v] of rateMap.entries()) {
    if (now - v.ts > RATE_TTL_MS) rateMap.delete(k);
  }
}

function allowRate(key: string, limitPerMin = 60) {
  const now = Date.now();
  cleanupRateMap(now);
  const entry = rateMap.get(key);
  if (entry && entry.count >= limitPerMin) return false;
  rateMap.set(key, { count: (entry?.count || 0) + 1, ts: now });
  return true;
}

function toDayStart(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function normalizeBehavior(raw: string) {
  const b = (raw || "").trim().toLowerCase();
  if (!b) return "unknown";

  if (b === "page_view") return "view";
  if (b === "view_home" || b === "view_prices" || b === "view_contact" || b === "view_login")
    return "view";
  if (b === "view_product" || b === "click_product") return "view_product";
  if (b === "call_phone") return "call";
  if (b === "open_wechat_qr") return "wechat";
  return b;
}

/**
 * 🧠 用户行为采集 API（稳定版）
 * - 使用 prisma 单例
 * - 兼容旧字段：spec / specification、staySeconds
 * - 数字字段统一转 number/null，避免类型报错
 */
export async function POST(req: Request) {
  try {
    // 1) 环境信息（IP、UA）
    const ip = pickFirstIp(
      req.headers.get("x-forwarded-for") ||
        req.headers.get("x-real-ip") ||
        req.headers.get("cf-connecting-ip")
    );

    const ua = req.headers.get("user-agent") || "";

    // 2) 解析 JSON（保护）
    let body: Record<string, unknown> = {};
    try {
      body = await req.json();
    } catch (e) {
      console.warn("⚠️ body JSON parse failed:", e);
      return NextResponse.json({ ok: false, msg: "Bad JSON" }, { status: 400 });
    }

    const bodyUa = toStringOrNull(body.ua);
    if (isBotUserAgent(`${ua} ${bodyUa || ""}`)) {
      return NextResponse.json({ ok: true, skipped: true, reason: "bot" });
    }

    // 3) 字段解析（兼容老字段）
    const userId = toStringOrNull(body.userId) || "guest";
    const page = toStringOrNull(body.page) || "";
    const behaviorRaw = toStringOrNull(body.behavior) || "unknown";
    const behavior = normalizeBehavior(behaviorRaw);
    const detail = toStringOrNull(body.detail) || "";
    const value = toNumberOrNull(body.value);

    const duration = toNumberOrNull(body.duration) || toNumberOrNull(body.staySeconds) || null;

    const productId = toNumberOrNull(body.productId);
    const productName = toStringOrNull(body.productName);

    const specification = toStringOrNull(body.spec) || toStringOrNull(body.specification) || null;

    const sourceUrl = toStringOrNull(body.sourceUrl);

    const device = toStringOrNull(body.device);
    const os = toStringOrNull(body.os);
    const browser = toStringOrNull(body.browser);

    const latitude = toNumberOrNull(body.latitude);
    const longitude = toNumberOrNull(body.longitude);

    const rateKey = buildRateKey(ip, userId, behavior, page, productId);
    if (!allowRate(rateKey, 120)) {
      return NextResponse.json({ ok: true, skipped: true });
    }

    // 4) 写入 DB
    // ⚠️ 注意：这里的 model 名称以你 Prisma schema 为准：
    // - 如果你的 model 叫 user_behavior，就用 prisma.user_behavior
    // - 如果你的 model 叫 UserBehavior / userBehavior，就改成 prisma.userBehavior
    await prisma.user_behavior.create({
      data: {
        userId,
        page,
        behavior,
        detail,
        value,
        duration,
        productId,
        productName,
        specification,
        sourceUrl,
        device,
        os,
        browser,
        ip,
        ua,
        latitude,
        longitude,
      },
    });

    // ✅ 同步写入按日汇总（用于报表/趋势）
    const day = toDayStart(new Date());
    const summaryProductId = productId ?? 0;
    const summarySpec = specification ?? "";
    const incDuration = duration ? Number(duration) : 0;
    await prisma.$executeRaw`
      INSERT INTO behavior_daily_stats
        (date, productId, productName, specification, behavior, count, totalDuration)
      VALUES
        (${day}, ${summaryProductId}, ${productName}, ${summarySpec}, ${behavior}, 1, ${incDuration})
      ON DUPLICATE KEY UPDATE
        count = count + 1,
        totalDuration = totalDuration + ${incDuration},
        productName = COALESCE(VALUES(productName), productName)
    `;

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    console.error("❌ Behavior Save Error:", err);
    const error = err instanceof Error ? err : new Error("unknown error");
    return NextResponse.json(
      { ok: false, error: "行为记录失败", message: error.message || "unknown error" },
      { status: 500 }
    );
  }
}
