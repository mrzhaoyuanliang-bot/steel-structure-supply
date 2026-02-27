// src/lib/news-basket.ts
import { BASE_PRICE_PRODUCTS } from "@/lib/productCatalog";

function toStr(v: unknown) {
  return String(v ?? "").trim();
}

export function normalizeSpecText(input: unknown): string {
  const raw = toStr(input)
    .replace(/[＊*xX]/g, "×")
    .replace(/\s+/g, "");

  if (!raw) return "";
  if (!raw.includes("×")) return raw;

  const parts = raw
    .split("×")
    .map((x) => x.trim())
    .filter(Boolean);

  return parts.join("×");
}

export function normalizeWarehouseName(input: unknown): string {
  return toStr(input).replace(/\s+/g, " ");
}

export function getProductTypeLabel(productType: string) {
  const hit = (BASE_PRICE_PRODUCTS || []).find((x) => String(x.code || "") === productType);
  return hit?.label || productType;
}

export function formatDeltaWord(delta: number) {
  if (delta > 0) return "涨";
  if (delta < 0) return "跌";
  return "持平";
}

export function formatNewsPreviewLine(input: {
  productLabel: string;
  specText: string;
  warehouseName: string;
  price: number;
  delta: number;
}) {
  const { productLabel, specText, warehouseName, price, delta } = input;
  const word = formatDeltaWord(delta);
  const absDelta = Math.abs(delta);
  return `「${productLabel}${specText} 今日${warehouseName}价格 ${price} 元/吨，较昨日${word}${absDelta}元。」`;
}
