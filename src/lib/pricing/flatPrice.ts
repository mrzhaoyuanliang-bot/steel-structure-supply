// /Users/zhaoyuanliang/www/gangxintong-frontend-server-2026-01-18 5/src/lib/pricing/flatPrice.ts
import type { UnifiedQuoteRow } from "@/lib/pricing/unifiedSnapshot";
import {
  rebuildFlatPricesForProduct,
  rebuildFlatPricesFromRows,
} from "@/lib/pricing/basePricePublish";
import { publishNewsFromBasket } from "@/lib/newsBasketAutoNews";
import { getProductCategory, isBasePriceProduct } from "@/lib/productCatalog";
import { readUnifiedSnapshotRows } from "@/lib/pricing/snapshotReader";

function delayMsForAttempt(attempt: number) {
  if (attempt <= 1) return 5_000;
  if (attempt === 2) return 30_000;
  return 120_000;
}

export async function upsertFlatPrices(
  productType: string,
  rows: UnifiedQuoteRow[]
): Promise<{ count: number }> {
  if (!productType) return { count: 0 };

  const category = getProductCategory(productType);
  const shouldUseSnapshotRows =
    !isBasePriceProduct(productType) && (category === "管材" || category === "型钢");

  const out = shouldUseSnapshotRows
    ? await rebuildFlatPricesFromRows(
        productType,
        rows.length
          ? rows
          : await readUnifiedSnapshotRows(productType, {
              takeRaw: 120,
              takeFinal: 10000,
              dropInvalidPrice: true,
              includeWarehouseVariants: true,
              includeSourceVariants: true,
            })
      )
    : await rebuildFlatPricesForProduct(productType);

  // 扁平表更新后，自动触发“新闻报价篮子”发布（失败不影响主流程）
  setTimeout(() => {
    void publishNewsFromBasket({
      trigger: `flat_sync:${productType}`,
      targetProductType: productType,
    }).catch((err) => {
      console.error("❌ 自动发布新闻失败:", err?.message || err);
    });
  }, 0);

  return out;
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
