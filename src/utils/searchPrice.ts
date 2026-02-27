import { PRODUCTS } from "@/data/products";

export interface SearchResult {
  name: string;
  size: string;
  price: string;
  material: string;
  standard: string;
  origin: string;
}

export function searchProductPrice(productName: string, size: string): SearchResult[] {
  const results: SearchResult[] = [];

  if (!productName) return results;

  for (const p of PRODUCTS) {
    if (p.name.includes(productName) || productName.includes(p.name)) {
      for (const spec of p.specs) {
        if (!size || spec.size.includes(size)) {
          results.push({
            name: p.name,
            size: spec.size,
            price: spec.price,
            material: p.material,
            standard: p.standard,
            origin: p.origin,
          });
        }
      }
    }
  }

  return results;
}
