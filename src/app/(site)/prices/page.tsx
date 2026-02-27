// src/app/(site)/prices/page.tsx
"use client";

import { useMemo } from "react";
import PricesPageTable from "@/components/price/PricesPageTable";
import { PRODUCT_CATALOG, BASE_PRICE_PRODUCTS } from "@/lib/productCatalog";

export default function PricesPage() {
  const BASE_PRODUCTS = useMemo(() => {
    const codes = new Set((BASE_PRICE_PRODUCTS || []).map((p) => String(p?.code || "")));
    const list = PRODUCT_CATALOG.filter((p) => codes.has(String(p.code)));
    return list.length ? list : PRODUCT_CATALOG;
  }, []);

  return <PricesPageTable BASE_PRODUCTS={BASE_PRODUCTS} />;
}
