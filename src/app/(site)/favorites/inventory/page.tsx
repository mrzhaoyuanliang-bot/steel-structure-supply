// src/app/(site)/favorites/inventory/page.tsx
"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import type { InventoryRow } from "@/types/inventory";

type EditState = {
  currentSpec: string;
  quantity: string;
};

export default function InventoryListPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const contractId = searchParams.get("contractId");
  const holdOrderId = searchParams.get("holdOrderId");

  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [editMap, setEditMap] = useState<Record<number, EditState>>({});

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true);
        const query = new URLSearchParams();
        if (contractId) query.set("contractId", contractId);
        if (holdOrderId) query.set("holdOrderId", holdOrderId);
        const res = await fetch(`/api/inventory?${query.toString()}`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !Array.isArray(json?.rows)) {
          throw new Error(json?.msg || "库存列表加载失败");
        }
        const nextRows = json.rows as InventoryRow[];
        setRows(nextRows);
        setEditMap(
          Object.fromEntries(
            nextRows.map((row) => [
              row.id,
              { currentSpec: row.currentSpec || "", quantity: String(row.quantity) },
            ])
          )
        );
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "库存列表加载失败");
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, [contractId, holdOrderId]);

  const reload = async () => {
    const query = new URLSearchParams();
    if (contractId) query.set("contractId", contractId);
    if (holdOrderId) query.set("holdOrderId", holdOrderId);
    const res = await fetch(`/api/inventory?${query.toString()}`, { cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.ok === false || !Array.isArray(json?.rows)) {
      throw new Error(json?.msg || "库存列表加载失败");
    }
    const nextRows = json.rows as InventoryRow[];
    setRows(nextRows);
    setEditMap(
      Object.fromEntries(
        nextRows.map((row) => [
          row.id,
          { currentSpec: row.currentSpec || "", quantity: String(row.quantity) },
        ])
      )
    );
  };

  const handleSave = async (id: number) => {
    const form = editMap[id];
    if (!form) return;
    try {
      setSavingId(id);
      const res = await fetch(`/api/inventory/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentSpec: form.currentSpec,
          quantity: Number(form.quantity),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.inventory) {
        throw new Error(json?.msg || "保存库存失败");
      }
      toast.success("库存已更新");
      await reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存库存失败");
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("确认删除这条库存吗？")) return;
    try {
      setDeletingId(id);
      const res = await fetch(`/api/inventory/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "删除库存失败");
      }
      toast.success("库存已删除");
      await reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除库存失败");
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-gray-50 pb-16">
        <div className="gxt-container px-4 py-10 md:px-8">
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载库存列表...
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container flex items-center justify-between px-4 py-6 md:px-8">
          <h1 className="text-3xl font-extrabold text-gray-900">库存列表</h1>
          <Button variant="outline" onClick={() => router.back()} className="h-8 rounded-full px-3 text-xs font-semibold">
            <ChevronLeft className="mr-1 h-3 w-3" />
            返回
          </Button>
        </div>
      </div>

      <div className="gxt-container space-y-4 px-4 py-6 md:px-8">
        {rows.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center text-sm text-gray-400 shadow-sm">
            暂无库存记录。
          </div>
        ) : (
          rows.map((row) => {
            const form = editMap[row.id] || {
              currentSpec: row.currentSpec || "",
              quantity: String(row.quantity),
            };

            return (
              <section key={row.id} className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <div className="text-xs text-gray-500">品种</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{row.productName}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500">合同规格</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{row.originalSpec || "—"}</div>
                  </div>
                  <label>
                    <div className="text-xs text-gray-500">当前库存规格</div>
                    <input
                      value={form.currentSpec}
                      onChange={(e) =>
                        setEditMap((prev) => ({
                          ...prev,
                          [row.id]: { ...form, currentSpec: e.target.value },
                        }))
                      }
                      className="mt-1 h-10 w-full rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                    />
                  </label>
                  <label>
                    <div className="text-xs text-gray-500">数量</div>
                    <input
                      value={form.quantity}
                      onChange={(e) =>
                        setEditMap((prev) => ({
                          ...prev,
                          [row.id]: { ...form, quantity: e.target.value },
                        }))
                      }
                      className="mt-1 h-10 w-full rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                    />
                  </label>
                </div>

                <div className="mt-4 flex flex-wrap gap-3">
                  <Button
                    onClick={() => void handleSave(row.id)}
                    disabled={savingId === row.id}
                    className="h-9 rounded-full px-4 text-sm font-semibold"
                  >
                    {savingId === row.id ? "保存中..." : "保存编辑"}
                  </Button>
                  <Button asChild variant="outline" className="h-9 rounded-full px-4 text-sm font-semibold">
                    <Link href={`/favorites/inventory/${row.id}`}>规格转换</Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    className="h-9 rounded-full px-4 text-sm font-semibold"
                  >
                    <Link href={row.purchaseOrderId ? `/favorites/purchase-orders/${row.purchaseOrderId}` : `/favorites/inventory/${row.id}`}>
                      {row.purchaseOrderId ? "查看进货单" : "去库存详情"}
                    </Link>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => void handleDelete(row.id)}
                    disabled={deletingId === row.id}
                    className="h-9 rounded-full border-red-200 px-4 text-sm font-semibold text-red-600 hover:bg-red-50"
                  >
                    {deletingId === row.id ? "删除中..." : "删除"}
                  </Button>
                </div>
              </section>
            );
          })
        )}
      </div>
    </main>
  );
}
