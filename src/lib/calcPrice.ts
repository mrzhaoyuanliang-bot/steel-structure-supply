import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/* ===========================================================
   🔵 根据产品、厚度、宽度、成品类型，自动计算最终价格
   =========================================================== */
export async function calcFinalPrice({
  product_type, // strip_hot / strip_gi / c_steel
  thickness, // 厚度（数字）
  width, // 宽度（可选）
}: {
  product_type: string;
  thickness?: number;
  width?: number;
}) {
  /* -------------------------
     ① 获取基础价格
     ------------------------- */
  const baseRow: unknown[] = await prisma.$queryRawUnsafe(
    `SELECT base_price, tax_included FROM product_base_price 
     WHERE product_type = ? 
     ORDER BY updated_at DESC LIMIT 1`,
    product_type
  );

  if (!baseRow.length) {
    return { ok: false, reason: "no_base_price" };
  }

  const basePrice = Number((baseRow[0] as any).base_price);

  let finalPrice = basePrice;

  /* -------------------------
     ② 获取加价规则，并进行匹配
     ------------------------- */
  const rules: any[] = await prisma.$queryRawUnsafe(
    `SELECT * FROM price_rules WHERE product_type = ?`,
    product_type
  );

  if (rules.length > 0) {
    for (const r of rules) {
      /* 厚度匹配 */
      if ((r as any).rule_type === "thickness" && thickness != null) {
        if ((r as any).exact_value != null) {
          if (Number((r as any).exact_value) === thickness) {
            finalPrice += Number((r as any).extra_price);
          }
        } else if ((r as any).from_value != null || (r as any).to_value != null) {
          const from = (r as any).from_value ?? -9999;
          const to = (r as any).to_value ?? 9999;
          if (thickness >= from && thickness <= to) {
            finalPrice += Number((r as any).extra_price);
          }
        }
      }

      /* 宽度匹配 */
      if ((r as any).rule_type === "width" && width != null) {
        if ((r as any).exact_value != null) {
          if (Number((r as any).exact_value) === width) {
            finalPrice += Number((r as any).extra_price);
          }
        } else if ((r as any).from_value != null || (r as any).to_value != null) {
          const from = (r as any).from_value ?? -9999;
          const to = (r as any).to_value ?? 9999;
          if (width >= from && width <= to) {
            finalPrice += Number((r as any).extra_price);
          }
        }
      }

      /* 通用加价 */
      if ((r as any).rule_type === "general") {
        finalPrice += Number((r as any).extra_price);
      }

      /* 成品加价（如 C 型钢） */
      if ((r as any).rule_type === "extra_product") {
        finalPrice += Number((r as any).extra_price);
      }
    }
  }

  return {
    ok: true,
    basePrice,
    finalPrice,
    taxIncluded: !!(baseRow[0] as any).tax_included,
  };
}
