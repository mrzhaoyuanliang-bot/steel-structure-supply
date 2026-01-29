// src/backfillFavoritesKey.ts
import { prisma } from "@/lib/prisma";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";

/**
 * 目标：
 * - 回填 favorites.key（兼容历史：DB 里可能存在 NULL / ""）
 * - Prisma schema 若将 key 定义为 String（非空），Prisma where 不允许 equals:null
 *   => 用 SQL 先捞出 NULL/"" 的 id，再用 Prisma 正常查询 + include
 */

function norm(s: any) {
  return String(s ?? "").trim();
}

function normNumLike(s: any) {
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

  if (!(rows as any).length || !spec0) return null;

  // 1) spec + thickness
  if (th0) {
    const hit1 =
      rows.find(
        (r) =>
          specLooseEq(norm((r as any).spec), spec0) &&
          normNumLike((r as any).thickness) === th0 &&
          norm((r as any).key)
      ) || null;
    if ((hit1 as any).key) return hit1;
  }

  // 2) spec only
  const hit2 =
    rows.find((r) => specLooseEq(norm((r as any).spec), spec0) && norm((r as any).key)) || null;
  if ((hit2 as any).key) return hit2;

  // 3) contains fallback
  const specSlim = spec0.replace(/\s+/g, "").toLowerCase();
  const hit3 =
    rows.find((r) => {
      const rs = norm((r as any).spec)
        .replace(/\s+/g, "")
        .toLowerCase();
      if (!rs) return false;

      const ok = rs.includes(specSlim) || specSlim.includes(rs);
      if (!ok) return false;

      if (!norm((r as any).key)) return false;

      if (th0) return normNumLike((r as any).thickness) === th0;
      return true;
    }) || null;

  return (hit3 as any).key ? hit3 : null;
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

  for (const f of favs as any[]) {
    const code = norm((f.product as any).productType);
    const spec = norm(f.specification);
    const th = norm(f.thickness);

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
    if (!(hit as any).key) {
      fail++;
      continue;
    }

    await prisma.favorite.update({
      where: { id: (f as any).id },
      data: {
        key: (hit as any).key,
        specification: norm((hit as any).spec) || (f as any).specification || null,
        thickness: norm((hit as any).thickness) || (f as any).thickness || null,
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
