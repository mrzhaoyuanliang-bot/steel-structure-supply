// scripts/check-standards.ts
import { PRODUCT_CATALOG } from "../src/lib/productCatalog";
import { PRODUCT_TYPE_STANDARD } from "../src/lib/productStandards";

const codes = (PRODUCT_CATALOG || []).map((x: any) => x?.code).filter(Boolean);

const missing = codes.filter((c: string) => !PRODUCT_TYPE_STANDARD[c]);

console.log("PRODUCT_CATALOG codes:", codes.length);
console.log("Mapped standards:", Object.keys(PRODUCT_TYPE_STANDARD).length);

if (missing.length === 0) {
  console.log("✅ 标准映射已覆盖全部产品 code");
} else {
  console.log("❌ 缺少标准映射的 code：");
  missing.forEach((c: string) => console.log(" -", c));
  console.log("\n你需要把这些 code 补到 src/lib/productStandards.ts 里。");
}
