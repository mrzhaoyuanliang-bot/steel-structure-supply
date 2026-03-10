// 引入你目录里的产品大字典
import { PRODUCT_CATALOG } from "./productCatalog";

// 定义一个基础类型，解决 map 时的类型推断错误
export interface ProductSummary {
  code: string;
  label: string;
  // 允许其他属性存在但不强制定义
  [key: string]: unknown;
}

/**
 * 获取单个产品的完整配置（包含 thicknessList, widthList 等）
 * @param code 产品唯一编码，如 'strip_hot'
 */
export function getProductConfig(code: string) {
  return PRODUCT_CATALOG.find((p) => p.code === code);
}

/**
 * 获取用于“左侧下拉菜单”的基础产品列表
 * 过滤掉不需要在报价器里显示的冷门产品
 */
export function getBaseProducts(): ProductSummary[] {
  // 白名单：你想在下拉框里显示哪些产品
  const DISPLAY_CODES = [
    "strip_hot", // 热轧带钢
    "strip_galvanized", // 镀锌带钢
    "galvanized_square_rect_pipe", // 镀锌方矩管
    "pipe_gi", // 镀锌圆管
    "angle_steel", // 角钢
    "c_steel", // C型钢
    // 如果你有更多，加在这里
  ];

  // 从大字典里筛选出这些产品
  return PRODUCT_CATALOG.filter((p) => DISPLAY_CODES.includes(p.code));
}
