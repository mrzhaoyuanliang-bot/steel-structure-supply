// src/lib/slug.ts
import slugify from "slugify";
import { prisma } from "@/lib/prisma"; // ⭐ 这里必须是具名导入！

export async function generateUniqueSlug(name: string, id?: number) {
  if (!name) return `product-${id ?? "x"}`;

  // 清洗
  const cleaned = name
    .replace(/×/g, "x")
    .replace(/\*/g, "x")
    .replace(/：/g, ":")
    .replace(/\s+/g, "-");

  let base = slugify(cleaned, {
    lower: true,
    strict: true,
  });

  if (id) base = `${base}-${id}`;

  // 检查 slug 是否重复
  let uniqueSlug = base;
  let counter = 1;

  while (true) {
    const exist = await prisma.product.findFirst({
      where: { slug: uniqueSlug },
      select: { id: true },
    });

    if (!exist) break;

    uniqueSlug = `${base}-${counter}`;
    counter++;
  }

  return uniqueSlug;
}
