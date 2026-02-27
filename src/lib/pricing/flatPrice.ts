// src/lib/pricing/flatPrice.ts
import { prisma } from "@/lib/prisma";
import type { UnifiedQuoteRow } from "@/lib/pricing/unifiedSnapshot";
import { runFavoritePriceAlert } from "@/lib/sales/favoritePriceAlert";
import { publishNewsFromBasket } from "@/lib/newsBasketAutoNews";

function toNum(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function delayMsForAttempt(attempt: number) {
  if (attempt <= 1) return 5_000;
  if (attempt === 2) return 30_000;
  return 120_000;
}

export async function upsertFlatPrices(
  productType: string,
  rows: UnifiedQuoteRow[]
): Promise<{ count: number }> {
  if (!productType || !rows.length) return { count: 0 };

  const now = new Date();
  const data = rows.map((r) => ({
    productType,
    spec: String(r.spec || "").trim(),
    thickness: r.thickness ? String(r.thickness) : null,
    material: r.material ? String(r.material) : null,
    priceTax: toNum(r.priceTax) ?? 0,
    priceNet: toNum(r.priceNet),
    unit: "吨",
    warehouseName: r.warehouseName || null,
    latitude: toNum(r.latitude),
    longitude: toNum(r.longitude),
    sourceType: r.sourceType || null,
    sourceKey: r.sourceKey || null,
    sourceName: r.sourceName || r.factory || null,
    sourceTable: r.sourceTable || null,
    key: r.key || null,
    updatedAt: now,
  }));

  if (!data.length) return { count: 0 };

  for (const row of data) {
    await prisma.productpriceflat.upsert({
      where: {
        productType_spec_thickness_material_warehouseName: {
          productType: row.productType,
          spec: row.spec,
          thickness: row.thickness,
          material: row.material,
          warehouseName: row.warehouseName,
        },
      },
      update: row,
      create: row,
    });
  }

  // 扁平表更新后，触发收藏价格短信（失败不影响主流程）
  setTimeout(() => {
    void runFavoritePriceAlert().catch((err) => {
      console.error("❌ 收藏价格短信触发失败:", err?.message || err);
    });
  }, 0);

  // 扁平表更新后，自动触发“新闻报价篮子”发布（失败不影响主流程）
  setTimeout(() => {
    void publishNewsFromBasket({
      trigger: `flat_sync:${productType}`,
      targetProductType: productType,
    }).catch((err) => {
      console.error("❌ 自动发布新闻失败:", err?.message || err);
    });
  }, 0);

  return { count: data.length };
}

export function scheduleFlatPriceUpsert(
  productType: string,
  rows: UnifiedQuoteRow[],
  opts?: { maxAttempts?: number }
) {
  const maxAttempts = Math.max(1, opts?.maxAttempts ?? 3);
  let attempt = 0;

  const run = async () => {
    attempt += 1;
    try {
      await upsertFlatPrices(productType, rows);
    } catch (err: unknown) {
      console.error(
        `❌ 扁平表异步同步失败（${productType}）第 ${attempt} 次：`,
        err instanceof Error ? err.message : err
      );
      if (attempt < maxAttempts) {
        const delay = delayMsForAttempt(attempt);
        setTimeout(run, delay);
      }
    }
  };

  setTimeout(run, 0);
}
