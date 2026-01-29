/**
 * 图片处理工具函数
 */

/**
 * 规范化图片路径：确保非http开头的路径以 / 开头
 */
export function normalizePath(imagePath: string | null | undefined): string {
  if (!imagePath) return "/images/default-product.webp";
  const path = String(imagePath).trim();
  if (!path) return "/images/default-product.webp";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return path.startsWith("/") ? path : `/${path}`;
}

/**
 * 获取产品图片的最终显示路径，优先使用缩略图，回退到主图，最后使用默认图
 */
export function getProductImageUrl(product: {
  main_image_thumb?: string | null;
  main_image?: string | null;
}): string {
  return normalizePath(product.main_image_thumb || product.main_image);
}
