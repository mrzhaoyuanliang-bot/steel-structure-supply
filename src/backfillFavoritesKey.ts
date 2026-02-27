// src/backfillFavoritesKey.ts
import { prisma } from "@/lib/prisma";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";

/**
 * 目标：
 * - 回填 favorites.key（兼容历史：DB 里可能存在 NULL / ""）
 * - Prisma schema 若将 key 定义为 String（非空），Prisma where 不允许 equals:null
 *   => 用 SQL 先捞出 NULL/"" 的 id，再用 Prisma 正常查询 + include
 */

type AnyRecord = Record<string, unknown>;

function toRecord(value: unknown): AnyRecord | null {
  return value && typeof value === "object" ? (value as AnyRecord) : null;
}

function norm(s: unknown) {
  return String(s ?? "").trim();
}

function normNumLike(s: unknown) {
  const t = norm(s);
  if (!t) return "";
  const n = Number(t);
  if (!Number.isFinite(n)) return t;
  if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
  return String(n);
}

function specLooseEq(a: string, b: string) {
  const f = (x: string) =>
    norm(x)
      .replace(/[xX＊*]/g, "×")
      .replace(/\s+/g, " ")
      .toLowerCase();
  return f(a) === f(b);
}

function findHit(rows: unknown[], favSpec: string, favThickness: string): unknown | null {
  const spec0 = norm(favSpec);
  const th0 = normNumLike(favThickness);

  if (!Array.isArray(rows) || rows.length === 0 || !spec0) return null;

  // 1) spec + thickness
  if (th0) {
    const hit1 =
      rows.find(
        (r) => {
          const rec = toRecord(r) || {};
          return (
            specLooseEq(norm(rec.spec), spec0) &&
            normNumLike(rec.thickness) === th0 &&
            norm(rec.key)
          );
        }
      ) || null;
    const hitRec = toRecord(hit1);
    if (hitRec?.key) return hit1;
  }

  // 2) spec only
  const hit2 =
    rows.find((r) => {
      const rec = toRecord(r) || {};
      return specLooseEq(norm(rec.spec), spec0) && norm(rec.key);
    }) || null;
  if (toRecord(hit2)?.key) return hit2;

  // 3) contains fallback
  const specSlim = spec0.replace(/\s+/g, "").toLowerCase();
  const hit3 =
    rows.find((r) => {
      const rec = toRecord(r) || {};
      const rs = norm(rec.spec)
        .replace(/\s+/g, "")
        .toLowerCase();
      if (!rs) return false;

      const ok = rs.includes(specSlim) || specSlim.includes(rs);
      if (!ok) return false;

      if (!norm(rec.key)) return false;

      if (th0) return normNumLike(rec.thickness) === th0;
      return true;
    }) || null;

  return toRecord(hit3)?.key ? hit3 : null;
}

async function main() {
  // ✅ 用 SQL 先捞出 NULL/"" 的 id（绕开 Prisma 类型限制）
  // 注意：表名用 @@map("favorites") 的真实表名，这里就是 favorites
  const idRows = await prisma.$queryRaw<Array<{ id: number }>>`
    SELECT id
    FROM favorites
    WHERE \`key\` IS NULL OR \`key\` = ''
    ORDER BY id ASC
    LIMIT 5000
  `;

  const ids = (idRows || []).map((x) => Number(x.id)).filter((n) => Number.isFinite(n) && n > 0);

  if (!ids.length) {
    console.log("backfill favorites key: no rows need backfill");
    return;
  }

  // ✅ 再用 Prisma 正常查询，include product
  const favs = await prisma.favorite.findMany({
    where: { id: { in: ids } },
    include: {
      product: { select: { productType: true } },
    },
    orderBy: { id: "asc" },
  });

  const cache = new Map<string, unknown[]>(); // code -> rows
  let ok = 0;
  let fail = 0;

  for (const f of favs as unknown[]) {
    const record = toRecord(f) || {};
    const product = toRecord(record.product) || {};
    const code = norm(product.productType);
    const spec = norm(record.specification);
    const th = norm(record.thickness);

    if (!code || !spec) {
      fail++;
      continue;
    }

    let rows = cache.get(code);
    if (!rows) {
      rows = await readUnifiedSnapshotRows(code, { takeRaw: 120, takeFinal: 5000 });
      cache.set(code, rows || []);
    }

    const hit = findHit(rows || [], spec, th);
    const hitRec = toRecord(hit);
    if (!hitRec?.key) {
      fail++;
      continue;
    }

    await prisma.favorite.update({
      where: { id: Number(record.id) },
      data: {
        key: hitRec.key as string,
        specification: norm(hitRec.spec) || (record.specification as string | null) || null,
        thickness: norm(hitRec.thickness) || (record.thickness as string | null) || null,
      },
    });

    ok++;
  }

  console.log("backfill favorites key:", {
    ok,
    fail,
    total: favs.length,
    selectedIds: ids.length,
    cachedCodes: cache.size,
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
