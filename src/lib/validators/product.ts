// src/lib/validators/product.ts
import { z } from "zod";

export const productCreateSchema = z.object({
  category: z.string().min(1, "请选择产品类别"),
  name: z.string().min(1, "请输入产品名称"),
  spec: z.string().optional().nullable(),
  price: z.coerce.number().nonnegative().optional().nullable(),
  price_no_tax: z.coerce.number().nonnegative().optional().nullable(),
  unit: z.string().default("元/吨").optional().nullable(),

  description: z.string().optional().nullable(),
  material: z.string().optional().nullable(),
  standard: z.string().optional().nullable(),
  origin: z.string().optional().nullable(),
  features: z.string().optional().nullable(),
  gallery: z.unknown().optional().nullable(),

  // ✅ 报价扩展字段（新增）
  quote_price: z.coerce.number().nonnegative().optional().nullable(),
  quote_remark: z.string().optional().nullable(),
  quote_created_at: z.string().datetime().optional().nullable(),
});

export const productUpdateSchema = productCreateSchema.extend({
  id: z.coerce.number().int().positive(),
});

export type ProductCreateInput = z.infer<typeof productCreateSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
