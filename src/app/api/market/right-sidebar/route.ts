// src/app/api/market/right-sidebar/route.ts
import { NextResponse } from "next/server";
import { parseBusinessDate, toBusinessIsoString } from "@/lib/date";
import { getDB } from "@/lib/db";
import { BASE_PRICE_PRODUCTS } from "@/lib/productCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AnyRow = Record<string, unknown>;

function safeNum(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function fmtDT(d: unknown): string | null {
  return toBusinessIsoString(d);
}

function fmtShortLabel(d: unknown): string {
  const parsed = parseBusinessDate(d);
  if (!parsed) return "";
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  return `${month}-${day}`;
}

function trendFromDelta(delta: number) {
  if (delta > 0) return "up";
  if (delta < 0) return "down";
  return "flat";
}

function normalizeWarehouseKey(raw: unknown) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const compact = s.replace(/\s+/g, "");
  const normalizedDash = compact.replace(/[－—–]/g, "-");
  return normalizedDash.endsWith("仓") ? normalizedDash.slice(0, -1) : normalizedDash;
}

type QueryableDB = { query: (sql: string, params: unknown[]) => Promise<[unknown, unknown?]> };

async function safeQuery(db: QueryableDB, sql: string, params: unknown[] = []) {
  try {
    const [rows] = await db.query(sql, params);
    return (Array.isArray(rows) ? rows : []) as AnyRow[];
  } catch (e) {
    return { __error: e } as AnyRow;
  }
}

/**
 * ✅ 右侧栏：仓库涨跌快照 + 钢信通指数
 * - 关键修复：MySQL DATETIME 参数必须传 Date/ISO，不要 String(Date.toString())
 * - 输出结构与 HomeClient.tsx 的映射保持一致：
 *   { ok, asOf, moves, index, note }
 */
export async function GET() {
  try {
    const db = await getDB();

    // 仅使用“基础价”品类作为右侧栏的篮子
    const basket = (BASE_PRICE_PRODUCTS || [])
      .map((p) => ({
        code: String(p.code || "").trim(),
        label: String(p.label || "").trim(),
      }))
      .filter((x) => x.code);

    const productTypes = basket.map((x) => x.code);

    if (!productTypes.length) {
      return NextResponse.json({
        ok: true,
        asOf: null,
        moves: [],
        index: null,
        note: "未配置基础价品类（BASE_PRICE_PRODUCTS 为空）",
      });
    }

    // 1) 先取“今天”的每个产品+仓库最新快照；若今天无更新则回退到“最近一次”
    let isTodayMode = true;
    const buildDateWhere = () =>
      isTodayMode
        ? "snapshotAt >= CURDATE() AND snapshotAt < DATE_ADD(CURDATE(), INTERVAL 1 DAY)"
        : "1=1";

    let latestPerRows = await safeQuery(
      db,
      `
      SELECT productType, warehouseName, MAX(snapshotAt) AS latestAt
      FROM market_base_price_snapshot
      WHERE ${buildDateWhere()}
        AND productType IN (${productTypes.map(() => "?").join(",")})
      GROUP BY productType, warehouseName
      `,
      [...productTypes]
    );

    if ((latestPerRows as AnyRow)?.__error) throw (latestPerRows as AnyRow).__error;

    if (!Array.isArray(latestPerRows) || latestPerRows.length === 0) {
      isTodayMode = false;
      latestPerRows = await safeQuery(
        db,
        `
        SELECT productType, warehouseName, MAX(snapshotAt) AS latestAt
        FROM market_base_price_snapshot
        WHERE ${buildDateWhere()}
          AND productType IN (${productTypes.map(() => "?").join(",")})
        GROUP BY productType, warehouseName
        `,
        [...productTypes]
      );

      if ((latestPerRows as AnyRow)?.__error) throw (latestPerRows as AnyRow).__error;
      if (!Array.isArray(latestPerRows) || latestPerRows.length === 0) {
        return NextResponse.json({
          ok: true,
          asOf: null,
          moves: [],
          index: null,
          note: "暂无快照数据（market_base_price_snapshot）",
        });
      }
    }

    const latestAtMs = latestPerRows
      .map((r) => (r as AnyRow)?.latestAt)
      .map((d) => {
        if (!d) return 0;
        return parseBusinessDate(d)?.getTime() || 0;
      })
      .filter((t) => Number.isFinite(t) && t > 0);
    const latestAt = latestAtMs.length ? new Date(Math.max(...latestAtMs)) : null;

    // 2) 最新价（按产品+仓库；今天无更新则取最近一次）
    const todayRows = await safeQuery(
      db,
      `
      SELECT s.productType, s.warehouseName, s.basePrice AS todayPrice, s.snapshotAt
      FROM market_base_price_snapshot s
      JOIN (
        SELECT productType, warehouseName, MAX(snapshotAt) AS latestAt
        FROM market_base_price_snapshot
        WHERE ${buildDateWhere()}
          AND productType IN (${productTypes.map(() => "?").join(",")})
        GROUP BY productType, warehouseName
      ) t
        ON t.productType = s.productType
       AND t.warehouseName = s.warehouseName
       AND t.latestAt = s.snapshotAt
      `,
      [...productTypes]
    );

    if ((todayRows as AnyRow)?.__error) throw (todayRows as AnyRow).__error;

    // 3) 取“今日之前”的最近一条作为前值（按产品+仓库）
    const prevSnapshotRows = await safeQuery(
      db,
      `
      SELECT p.productType, p.warehouseName, p.basePrice AS prevPrice, p.snapshotAt AS prevAt
      FROM market_base_price_snapshot p
      JOIN (
        SELECT productType, warehouseName, MAX(snapshotAt) AS prevAt
        FROM market_base_price_snapshot
        WHERE snapshotAt < CURDATE()
          AND productType IN (${productTypes.map(() => "?").join(",")})
        GROUP BY productType, warehouseName
      ) x
        ON x.productType = p.productType
       AND x.warehouseName = p.warehouseName
       AND x.prevAt = p.snapshotAt
      `,
      [...productTypes]
    );

    if ((prevSnapshotRows as AnyRow)?.__error) throw (prevSnapshotRows as AnyRow).__error;

    const prevMap = new Map<string, { prevPrice: number; prevAt: Date | null }>();
    let latestPrevAt: Date | null = null;
    for (const r of prevSnapshotRows as AnyRow[]) {
      const pt = String(r.productType || "").trim();
      const wh = String(r.warehouseName || "").trim();
      const whKey = normalizeWarehouseKey(wh);
      const prevPrice = safeNum(r.prevPrice, 0);
      const prevAt = parseBusinessDate(r.prevAt);
      if (pt && whKey) prevMap.set(`${pt}__${whKey}`, { prevPrice, prevAt });
      if (prevAt && (!latestPrevAt || prevAt > latestPrevAt)) latestPrevAt = prevAt;
    }

    // 4) 组装 moves（给右侧栏 PriceDeltaPanel）
    const labelMap = new Map<string, string>();
    for (const b of basket) labelMap.set(b.code, b.label || b.code);

    const group = new Map<string, AnyRow[]>();
    for (const r of todayRows as AnyRow[]) {
      const pt = String(r.productType || "").trim();
      if (!pt) continue;
      if (!group.has(pt)) group.set(pt, []);
      group.get(pt)!.push(r);
    }

    const moves = productTypes
      .map((pt) => {
        const rows = group.get(pt) || [];
        if (!rows.length) return null;

        // 每个品类最多取 6 个仓库（避免右侧太长）
        const sortedRows = [...rows].sort((a, b) => {
          const wa = normalizeWarehouseKey(a.warehouseName || "");
          const wb = normalizeWarehouseKey(b.warehouseName || "");
          const prevA = prevMap.get(`${pt}__${wa}`) || null;
          const prevB = prevMap.get(`${pt}__${wb}`) || null;
          const da = prevA ? safeNum(a.todayPrice, 0) - safeNum(prevA.prevPrice, 0) : 0;
          const db = prevB ? safeNum(b.todayPrice, 0) - safeNum(prevB.prevPrice, 0) : 0;
          return Math.abs(db) - Math.abs(da);
        });

        const warehouses = sortedRows.slice(0, 6).map((r) => {
          const wh = String(r.warehouseName || "").trim() || "—";
          const whKey = normalizeWarehouseKey(wh);
          const todayPrice = safeNum(r.todayPrice, 0);
          const prev = prevMap.get(`${pt}__${whKey}`) || null;
          const hasPrev = !!prev;
          const prevPrice = hasPrev ? safeNum(prev.prevPrice, 0) : todayPrice;
          const delta = isTodayMode && hasPrev ? safeNum(todayPrice - prevPrice, 0) : 0;

          const changePercent =
            isTodayMode && hasPrev && prevPrice > 0
              ? Number(((delta / prevPrice) * 100).toFixed(2))
              : 0;

          return {
            warehouseName: wh,
            // HomeClient 映射字段
            priceChange: delta,
            basePrice: isTodayMode ? prevPrice : todayPrice, // 今日无更新：基准=当前价
            marketPrice: todayPrice, // 今日价（basePrice）
            changePercent,
            trend: trendFromDelta(delta),
          };
        });

        return {
          productName: labelMap.get(pt) || pt,
          warehouses,
        };
      })
      .filter(Boolean);

    // 5) 组装 index（给右侧栏 SxtIndexPanel）
    //    优先读取 market_index_daily（历史累计指数），组件仍展示当日分项涨跌
    const components = productTypes.map((pt) => {
      const rows = group.get(pt) || [];
      const pctList = rows
        .map((r) => {
          const wh = String(r.warehouseName || "").trim() || "—";
          const whKey = normalizeWarehouseKey(wh);
          const prev = prevMap.get(`${pt}__${whKey}`) || null;
          const prevPrice = prev ? safeNum(prev.prevPrice, 0) : 0;
          const todayPrice = safeNum(r.todayPrice, 0);
          const delta = isTodayMode ? safeNum(todayPrice - prevPrice, 0) : 0;
          if (prevPrice <= 0) return 0;
          return (delta / prevPrice) * 100;
        })
        .filter((x) => Number.isFinite(x));

      const pct =
        pctList.length > 0
          ? Number((pctList.reduce((a, b) => a + b, 0) / pctList.length).toFixed(2))
          : 0;

      return { productName: labelMap.get(pt) || pt, pct };
    });

    let todayPct =
      components.length > 0
        ? Number(
            (components.reduce((a, b) => a + safeNum(b.pct, 0), 0) / components.length).toFixed(2)
          )
        : 0;

    let indexPoint = Number((1000 * (1 + todayPct / 100)).toFixed(2));
    let indexBaseDay = fmtDT(latestPrevAt || latestAt);

    const indexRows = await safeQuery(
      db,
      `
      SELECT
        date,
        base_date AS baseDate,
        base_point AS basePoint,
        index_point AS indexPoint,
        index_change AS indexChange,
        index_pct AS indexPct
      FROM market_index_daily
      ORDER BY date DESC
      LIMIT 1
      `
    );
    if (Array.isArray(indexRows) && indexRows.length > 0) {
      const row = indexRows[0] as AnyRow;
      const dbPoint = safeNum(row.indexPoint, 0);
      if (dbPoint > 0) indexPoint = dbPoint;
      const dbPct = safeNum(row.indexPct, NaN);
      if (Number.isFinite(dbPct)) todayPct = Number(dbPct.toFixed(2));
      const baseDate = fmtDT(row.baseDate);
      if (baseDate) indexBaseDay = baseDate;
    }

    const seriesRows = await safeQuery(
      db,
      `
      SELECT date, index_point AS indexPoint
      FROM market_index_daily
      ORDER BY date DESC
      LIMIT 7
      `
    );

    const series7d = Array.isArray(seriesRows)
      ? [...seriesRows]
          .reverse()
          .map((row) => ({
            label: fmtShortLabel((row as AnyRow).date),
            value: safeNum((row as AnyRow).indexPoint, 0),
          }))
          .filter((point) => point.label && point.value > 0)
      : [];

    const index = {
      baseDay: indexBaseDay,
      point: indexPoint,
      today: todayPct,
      components,
      series7d,
    };

    return NextResponse.json({
      ok: true,
      asOf: fmtDT(latestAt),
      moves,
      index,
      note: isTodayMode
        ? latestPrevAt
          ? ""
          : "未找到历史快照（涨跌对比可能不完整）"
        : "今日无更新，展示最近快照",
    });
  } catch (e: unknown) {
    console.error("right-sidebar GET error:", e);
    return NextResponse.json({
      ok: false,
      error: "右侧栏数据暂不可用",
    });
  }
}
