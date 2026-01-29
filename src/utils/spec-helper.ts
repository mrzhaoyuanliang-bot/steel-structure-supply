/**
 * 智能处理钢材规格，支持镜像翻转 (例如 "335*2.5" <-> "2.5*335")
 * 确保 SEO 和 调价系统 都能识别不同写法
 */
export function getSpecVariants(spec: string | null | undefined): string[] {
  if (!spec) return [];

  // 移除空格并统一格式
  const cleanSpec = spec.trim();
  const variants = [cleanSpec];

  // 如果包含 '*' 号，尝试进行镜像翻转
  if (cleanSpec.includes("*")) {
    const parts = cleanSpec.split("*");
    if (parts.length === 2) {
      const reversed = `${parts[1].trim()}*${parts[0].trim()}`;
      // 如果翻转后确实不一样，则加入变体列表
      if (reversed !== cleanSpec) {
        variants.push(reversed);
      }
    }
  }

  return variants;
}
