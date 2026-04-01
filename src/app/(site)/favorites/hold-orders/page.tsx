// src/app/(site)/favorites/hold-orders/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, Loader2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { formatHoldOrderDateTime } from "@/lib/hold-order-format";
import type { HoldOrderListRow } from "@/types/hold-order";

export default function HoldOrdersPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const listIdParam = Number(searchParams.get("listId") || 0) || null;
  const [rows, setRows] = useState<HoldOrderListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [needLogin, setNeedLogin] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [openingLoadingId, setOpeningLoadingId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [creatingDelivery, setCreatingDelivery] = useState(false);

  const loadRows = useCallback(async () => {
    try {
      setLoading(true);
      setNeedLogin(false);

      const query = listIdParam ? `?listId=${listIdParam}` : "";
      const res = await fetch(`/api/hold-orders${query}`, { cache: "no-store" });
      if (res.status === 401) {
        setNeedLogin(true);
        setRows([]);
        return;
      }
      if (res.status === 403) {
        toast.error("当前账号未开通留货清单");
        router.replace("/favorites");
        return;
      }

      const json = await res.json().catch(() => ({}));
      setRows(json?.ok && Array.isArray(json?.rows) ? (json.rows as HoldOrderListRow[]) : []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [listIdParam, router]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  useEffect(() => {
    setSelectedIds((prev) => prev.filter((id) => rows.some((row) => row.id === id)));
  }, [rows]);

  const handleDelete = async (id: number) => {
    if (deletingId === id) return;
    if (!window.confirm("确认删除这张留货单吗？删除后不可恢复。")) return;

    try {
      setDeletingId(id);
      const res = await fetch(`/api/hold-orders/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "删除失败");
      }

      toast.success("留货单已删除");
      setRows((prev) => prev.filter((item) => item.id !== id));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败");
    } finally {
      setDeletingId(null);
    }
  };

  const handleOpenLoadingOrder = async (holdOrderId: number) => {
    if (openingLoadingId === holdOrderId) return;

    try {
      setOpeningLoadingId(holdOrderId);
      const res = await fetch(`/api/loading-orders/from-hold-order/${holdOrderId}`, {
        method: "POST",
      });
      if (res.status === 401) {
        router.push("/favorites");
        return;
      }
      if (res.status === 403) {
        toast.error("当前账号未开通留货清单");
        return;
      }

      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order?.id) {
        throw new Error(json?.msg || "打开装车单失败");
      }

      router.push(`/favorites/loading-orders/${json.order.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "打开装车单失败");
    } finally {
      setOpeningLoadingId(null);
    }
  };

  const toggleSelected = (holdOrderId: number) => {
    setSelectedIds((prev) =>
      prev.includes(holdOrderId) ? prev.filter((id) => id !== holdOrderId) : [...prev, holdOrderId]
    );
  };

  const handleCreateDeliveryOrder = async () => {
    if (creatingDelivery) return;
    if (selectedIds.length === 0) {
      toast.error("请先勾选至少一张留货单");
      return;
    }

    const selectedRows = rows.filter((row) => selectedIds.includes(row.id));
    const contractNos = Array.from(
      new Set(selectedRows.map((row) => String(row.contractNoSnapshot || "").trim()).filter(Boolean))
    );
    if (contractNos.length > 1) {
      toast.error("请选择同一合同号的留货单生成发货单");
      return;
    }

    try {
      setCreatingDelivery(true);
      const loadingOrderIds: number[] = [];

      for (const holdOrderId of selectedIds) {
        const res = await fetch(`/api/loading-orders/from-hold-order/${holdOrderId}`, {
          method: "POST",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.order?.id) {
          throw new Error(json?.msg || "生成装车来源失败");
        }
        loadingOrderIds.push(Number(json.order.id));
      }

      router.push(`/favorites/delivery-orders/create?loadingOrderIds=${loadingOrderIds.join(",")}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "生成发货单失败");
    } finally {
      setCreatingDelivery(false);
    }
  };

  if (needLogin) {
    return (
      <main className="min-h-screen bg-gray-50 px-4 py-12">
        <div className="mx-auto max-w-xl rounded-3xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <div className="text-lg font-bold text-gray-900">请先登录</div>
          <div className="mt-2 text-sm text-gray-500">登录后才能查看留货清单。</div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="md:hidden">
            <div className="rounded-[28px] border border-gray-100 bg-gradient-to-b from-white to-gray-50/70 px-5 py-6 shadow-sm">
              <div className="text-center">
                <h1 className="text-[30px] font-extrabold tracking-tight text-gray-900">留货清单</h1>
              </div>
              <div className="mt-5 flex items-center justify-center gap-3">
                <div className="inline-flex h-11 items-center rounded-full bg-gray-100 px-5 text-base font-semibold text-gray-700">
                  共 <span className="mx-1 font-extrabold text-gray-900">{rows.length}</span> 张
                </div>
                <Button
                  variant="outline"
                  onClick={() => router.push("/me/sales-documents")}
                  className="h-11 rounded-full px-5 text-base font-semibold shadow-sm"
                >
                  <ChevronLeft className="mr-1.5 h-4 w-4" />
                  返回销售单据
                </Button>
              </div>
            </div>
          </div>

          <div className="hidden md:flex md:flex-row md:items-end md:justify-between">
            <div>
              <h1 className="text-3xl font-extrabold text-gray-900">留货清单</h1>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-full bg-gray-100 px-4 py-2 text-sm text-gray-700">
                共 <span className="font-extrabold text-gray-900">{rows.length}</span> 张
              </div>
              <Button
                onClick={() => void handleCreateDeliveryOrder()}
                disabled={creatingDelivery}
                className="h-8 rounded-full px-3 text-xs font-semibold"
              >
                {creatingDelivery ? "生成中..." : `生成发货单${selectedIds.length ? `（${selectedIds.length}）` : ""}`}
              </Button>
              <Button
                variant="outline"
                onClick={() => router.push("/me/sales-documents")}
                className="h-8 rounded-full px-3 text-xs font-semibold"
              >
                <ChevronLeft className="mr-1.5 h-3 w-3" />
                返回销售单据
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
          <div className="p-4 md:p-5">
            {loading ? (
              <div className="flex items-center justify-center gap-3 py-16 text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                正在加载留货单...
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-12 text-center text-sm text-gray-400">
                暂无留货单。
              </div>
            ) : (
              <div className="space-y-3">
                {rows.map((row) => (
                  <div key={row.id} className="rounded-2xl border border-gray-200 p-4">
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                      <div className="flex min-w-0 gap-3">
                        <label className="mt-1 inline-flex shrink-0 items-center">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(row.id)}
                            onChange={() => toggleSelected(row.id)}
                            className="h-4 w-4 rounded border-gray-300"
                          />
                        </label>
                        <div className="min-w-0">
                          <div className="text-base font-bold text-gray-900">{row.factoryName}</div>
                          <div className="mt-2 flex flex-wrap gap-3 text-sm text-gray-500">
                            <span>合同号：{row.contractNoSnapshot || "—"}</span>
                            <span>需方：{row.buyerNameSnapshot || "—"}</span>
                            <span>供应商：{row.supplierNameSnapshot || "—"}</span>
                            <span>来源清单：{row.listNameSnapshot || "—"}</span>
                            <span>商品项数：{row.itemCount}</span>
                            <span>创建时间：{formatHoldOrderDateTime(row.createdAt)}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-3">
                        <Button asChild variant="outline" className="h-9 rounded-full px-4 text-sm font-semibold">
                          <Link href={`/favorites/hold-orders/${row.id}`}>查看</Link>
                        </Button>
                        <Button asChild variant="outline" className="h-9 rounded-full px-4 text-sm font-semibold">
                          <Link href={`/favorites/hold-orders/${row.id}`}>编辑</Link>
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => void handleOpenLoadingOrder(row.id)}
                          disabled={openingLoadingId === row.id}
                          className="h-9 rounded-full px-4 text-sm font-semibold"
                        >
                          {openingLoadingId === row.id ? "打开中..." : "装车单"}
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => void handleDelete(row.id)}
                          disabled={deletingId === row.id}
                          className="h-9 rounded-full border-red-200 px-4 text-sm font-semibold text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="mr-1.5 h-4 w-4" />
                          {deletingId === row.id ? "删除中..." : "删除"}
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
