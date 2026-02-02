// src/app/api/futures/blackchain/route.ts
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic"; // 明确：依赖外部接口
export const revalidate = 600; // 10min（route-level 兜底）

type KRow = { date: string; close: number };

function toNumber(x: unknown): number {
  const n = Number(x);
  return Number.isFinite(n) ? n : NaN;
}

/** 归一化日期：尽量输出 YYYY-MM-DD */
function normalizeDate(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  // 常见：2025-12-22 或 2025-12-22 00:00:00
  const m1 = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m1) return m1[1];
  // 兼容：20251222
  const m2 = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m2) return `${m2[1]}-${m2[2]}-${m2[3]}`;
  return s; // 实在不符合就原样返回，但后续会过滤
}

async function fetchSinaDailyK(symbol: string): Promise<KRow[]> {
  // 新浪期货日线（非官方，免费）
  const url =
    "https://stock2.finance.sina.com.cn/futures/api/json.php/IndexService.getInnerFuturesDailyKLine?symbol=" +
    encodeURIComponent(symbol);

  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
      Referer: "https://finance.sina.com.cn/",
      Accept: "application/json,text/plain,*/*",
    },
    // ✅ 用 Next 推荐的 revalidate 方式，和路由 revalidate 一致
    next: { revalidate: 600 },
  });

  if (!res.ok) throw new Error(`upstream_not_ok:${res.status}`);

  // ✅ 先读 text，再 try parse（防止上游返回 HTML/风控页导致 json() 直接 throw）
  const text = await res.text();
  let data: unknown = null;
  try {
    data = JSON.parse(text);
  } catch {
    // 非 JSON：当作无数据（避免整条 API 500）
    return [];
  }

  if (!Array.isArray(data)) return [];

  const out: KRow[] = [];
  for (const row of data) {
    // 新浪一般是：[date, open, high, low, close, vol]
    if (!Array.isArray(row) || row.length < 5) continue;

    const date = normalizeDate(row[0]);
    // close 优先 row[4]；如果异常再回退
    const close = toNumber(row[4] || row[2] || row[1]);

    // 过滤掉不规范日期
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    if (!Number.isFinite(close)) continue;

    out.push({ date, close });
  }

  return out;
}

function intersectDates(a: KRow[], b: KRow[], c: KRow[]) {
  const sa = new Map(a.map((x) => [x.date, x.close]));
  const sb = new Map(b.map((x) => [x.date, x.close]));
  const sc = new Map(c.map((x) => [x.date, x.close]));

  const dates = Array.from(sa.keys())
    .filter((d) => sb.has(d) && sc.has(d))
    .sort(); // YYYY-MM-DD 字符串排序即可

  return { sa, sb, sc, dates };
}

export async function GET(req: Request) {
  try {
    const u = new URL(req.url);
    const limit = Math.min(Math.max(Number(u.searchParams.get("limit") || 90), 30), 240);

    // 黑链：螺纹 + 热卷 + 铁矿（连续）
    const [rb, hc, io] = await Promise.all([
      fetchSinaDailyK("RB0"),
      fetchSinaDailyK("HC0"),
      fetchSinaDailyK("I0"),
    ]);

    const { sa, sb, sc, dates } = intersectDates(rb, hc, io);

    if (dates.length < 10) {
      return NextResponse.json(
        { ok: false, reason: "not_enough_data", points: [] },
        { status: 200 }
      );
    }

    const useDates = dates.slice(-limit);

    const baseRB = sa.get(useDates[0]);
    const baseHC = sb.get(useDates[0]);
    const baseIO = sc.get(useDates[0]);

    if (!baseRB || !baseHC || !baseIO) {
      return NextResponse.json({ ok: false, reason: "base_missing", points: [] }, { status: 200 });
    }

    const points = useDates.map((d) => {
      const vRB = (sa.get(d)! / baseRB) * 100;
      const vHC = (sb.get(d)! / baseHC) * 100;
      const vIO = (sc.get(d)! / baseIO) * 100;
      const v = (vRB + vHC + vIO) / 3;
      return { date: d, value: Number(v.toFixed(2)) };
    });

    return NextResponse.json({ ok: true, points }, { status: 200 });
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, reason: e instanceof Error ? e.message : String(e), points: [] },
      { status: 200 }
    );
  }
}
