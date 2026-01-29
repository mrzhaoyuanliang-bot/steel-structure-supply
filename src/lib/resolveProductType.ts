import { PRODUCT_TYPES } from "@/constants/productTypes";

export function resolveProductType(category: string) {
  const entry = Object.entries(PRODUCT_TYPES).find(([key, value]) => value === category);

  return entry ? entry[0] : null;
}
