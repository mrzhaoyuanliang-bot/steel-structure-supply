"use client";

import { useCallback, useEffect, useState } from "react";

export type ProductPayload = {
  name: string;
  type: string;
  specification?: string | null;
  thickness?: string | null;
  factory?: string | null;
  image_url?: string | null;
  description?: string | null;
  standard?: string | null;
  material?: string | null;
  origin?: string | null;
  features?: string | null;
  gallery?: string[] | null;
};

export type ProductItem = ProductPayload & {
  id: number;
  created_at?: string;
  updated_at?: string;
};

export default function useProductManager() {
  const [items, setItems] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/products", { cache: "no-store" });
      const data = (await res.json()) as unknown;
      const record =
        data && typeof data === "object" ? (data as Record<string, unknown>) : null;
      const rawList = Array.isArray(record?.items)
        ? record?.items
        : Array.isArray(data)
          ? data
          : [];
      // 兼容 gallery 为字符串的情况
      const list: ProductItem[] = (rawList as Array<Record<string, unknown>>).map((p) => ({
        ...(p as Record<string, unknown>),
        gallery: Array.isArray(p.gallery)
          ? p.gallery
          : p.gallery
            ? safeParseJSON<string[]>(String(p.gallery), [])
            : [],
      })) as ProductItem[];
      setItems(list);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const create = useCallback(
    async (payload: ProductPayload) => {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("创建失败");
      await fetchList();
    },
    [fetchList]
  );

  const update = useCallback(
    async (id: number, payload: ProductPayload) => {
      const res = await fetch(`/api/admin/products/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("更新失败");
      await fetchList();
    },
    [fetchList]
  );

  const remove = useCallback(
    async (id: number) => {
      if (!confirm("确定要删除这个产品吗？")) return;
      const res = await fetch(`/api/admin/products/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("删除失败");
      await fetchList();
    },
    [fetchList]
  );

  const byId = useCallback((id: number) => items.find((i) => i.id === id), [items]);

  return {
    items,
    loading,
    fetchList,
    create,
    update,
    remove,
    byId,
  };
}

function safeParseJSON<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
