// 统一的收藏Key生成和管理工具
import { SpecData } from "@/types/common";

// 收藏Key的标准化格式
export interface FavoriteKeyComponents {
  productType: string;
  spec: string;
  thickness?: string | null;
  material?: string | null;
  factory?: string | null;
}

// 收藏Key的验证结果
export interface KeyValidationResult {
  isValid: boolean;
  components?: FavoriteKeyComponents;
  error?: string;
}

/**
 * 标准化收藏Key格式
 * 格式: {productType}|{spec}|{thickness}|{material}|{factory}
 * 示例: strip_hot|355*2.5|2.5|Q235|宝钢
 */
export function generateFavoriteKey(components: FavoriteKeyComponents): string {
  const { productType, spec, thickness, material, factory } = components;
  const toTrim = (v: unknown) => (typeof v === "string" ? v.trim() : "");

  // 验证必要字段
  if (!productType || !spec) {
    throw new Error("productType 和 spec 是必填字段");
  }

  const parts = [
    productType.trim(),
    spec.trim(),
    toTrim(thickness) || "",
    toTrim(material) || "",
    toTrim(factory) || "",
  ];

  return parts.join("|");
}

/**
 * 解析收藏Key
 */
export function parseFavoriteKey(key: string): KeyValidationResult {
  if (!key || typeof key !== "string") {
    return { isValid: false, error: "Key 必须是非空字符串" };
  }

  const parts = key.split("|").map((part) => part.trim());

  if (parts.length < 2) {
    return { isValid: false, error: "Key 格式不正确，至少需要 productType 和 spec" };
  }

  const [productType, spec, thickness, material, factory] = parts;

  if (!productType || !spec) {
    return { isValid: false, error: "productType 和 spec 不能为空" };
  }

  const components: FavoriteKeyComponents = {
    productType,
    spec,
    thickness: thickness || null,
    material: material || null,
    factory: factory || null,
  };

  return { isValid: true, components };
}

/**
 * 从规格数据生成收藏Key
 */
export function createKeyFromSpecData(
  data: SpecData & { productType: string; factory?: string | null }
): string {
  const { productType, spec, thickness, material, factory } = data;

  // 使用 display spec 或构造 spec
  const displaySpec = spec || thickness ? `${thickness || ""}${material || ""}` : "";

  return generateFavoriteKey({
    productType,
    spec: displaySpec,
    thickness,
    material,
    factory,
  });
}

/**
 * 规范化现有Key（兼容旧版本）
 */
export function normalizeLegacyKey(legacyKey: string): string {
  // 移除常见的旧格式前缀
  const cleanKey = legacyKey
    .replace(/^[A-Z]+_/, "") // 移除前缀如 BASE_
    .replace(/:/g, "|") // 替换分隔符
    .trim();

  // 解析并重新生成
  const parsed = parseFavoriteKey(cleanKey);
  if (parsed.isValid && parsed.components) {
    return generateFavoriteKey(parsed.components);
  }

  // 如果解析失败，返回清理后的key（保持向后兼容）
  return cleanKey;
}

/**
 * 检查两个Key是否等价（兼容不同格式）
 */
export function areKeysEquivalent(key1: string, key2: string): boolean {
  const normalized1 = normalizeLegacyKey(key1);
  const normalized2 = normalizeLegacyKey(key2);

  const parsed1 = parseFavoriteKey(normalized1);
  const parsed2 = parseFavoriteKey(normalized2);

  if (!parsed1.isValid || !parsed2.isValid) {
    return normalized1 === normalized2;
  }

  // 比较核心字段
  const c1 = parsed1.components!;
  const c2 = parsed2.components!;

  return (
    c1.productType === c2.productType &&
    c1.spec === c2.spec &&
    c1.thickness === c2.thickness &&
    c1.material === c2.material
  );
}

/**
 * 获取Key的主要标识符（用于去重）
 */
export function getKeyIdentifier(key: string): string {
  const parsed = parseFavoriteKey(key);
  if (!parsed.isValid) {
    return normalizeLegacyKey(key);
  }

  const { productType, spec, thickness, material } = parsed.components!;
  return `${productType}|${spec}|${thickness || ""}|${material || ""}`;
}

/**
 * 检测产品类型（用于分类显示）
 */
export function detectProductCategory(productType: string): "base" | "pipe" | "steel" | "other" {
  const pt = productType.toLowerCase();

  if (/(pipe|tube)/i.test(pt)) return "pipe";
  if (
    /(angle|channel|u_steel|profile|h_beam|i_beam|flat_bar|flat_hot_steel|flat_gi_steel|round_steel|round_gi_steel|beam|c_steel|z_steel)/i.test(
      pt
    )
  )
    return "steel";
  if (/(strip|coil|plate|sheet|band)/i.test(pt)) return "base";

  return "other";
}

/**
 * 生成用户友好的显示名称
 */
export function getDisplayName(key: string): string {
  const parsed = parseFavoriteKey(key);
  if (!parsed.isValid) {
    return key;
  }

  const { spec, thickness, material, factory } = parsed.components!;

  let display = spec;
  if (thickness && !spec.includes(thickness)) {
    display = `${thickness}${display}`;
  }
  if (material && !display.includes(material)) {
    display = `${display}${material}`;
  }
  if (factory) {
    display = `${display}(${factory})`;
  }

  return display;
}

/**
 * 批量规范化Keys
 */
export function batchNormalizeKeys(keys: string[]): { normalized: string[]; errors: string[] } {
  const normalized: string[] = [];
  const errors: string[] = [];

  for (const key of keys) {
    try {
      const normalizedKey = normalizeLegacyKey(key);
      const validation = parseFavoriteKey(normalizedKey);

      if (validation.isValid) {
        normalized.push(normalizedKey);
      } else {
        errors.push(`Key "${key}" 格式错误: ${validation.error}`);
      }
    } catch (error) {
      errors.push(
        `Key "${key}" 处理失败: ${error instanceof Error ? (error as Error).message : "未知错误"}`
      );
    }
  }

  return { normalized, errors };
}

// 常用产品类型映射（用于显示名称）
export const PRODUCT_TYPE_LABELS: Record<string, string> = {
  strip_hot: "热轧带钢",
  strip_galvanized: "镀锌带钢",
  coil_galvanized: "镀锌卷钢",
  coil_color: "彩涂卷钢",
  c_steel: "C型钢",
  z_steel: "Z型钢",
  i_beam: "工字钢",
  i_beam_gi: "镀锌工字钢",
  h_steel: "H型钢",
  flat_bar: "扁钢",
  flat_hot_steel: "热轧扁钢",
  flat_gi_steel: "镀锌扁钢",
  round_steel: "圆钢",
  round_gi_steel: "镀锌圆钢",
  pipe: "钢管",
  tube: "管材",
};

/**
 * 获取产品类型的显示名称
 */
export function getProductTypeLabel(productType: string): string {
  return PRODUCT_TYPE_LABELS[productType] || productType;
}
