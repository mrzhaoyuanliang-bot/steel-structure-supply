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

function buildInventoryHref(row: HoldOrderListRow) {
  const query = new URLSearchParams();
  if (row.contractOrderId) query.set("contractId", String(row.contractOrderId));
  return `/favorites/inventory?${query.toString()}`;
}

export default function HoldOrdersPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const listIdParam = Number(searchParams.get("listId") || 0) || null;
  const [rows, setRows] = useState<HoldOrderListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [needLogin, setNeedLogin] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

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
                <h1 className="text-[30px] font-extrabold tracking-tight text-gray-900">
                  留货清单
                </h1>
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
              <div className="overflow-x-auto rounded-2xl border border-gray-200">
                <table className="min-w-[1040px] table-fixed border-collapse text-sm text-gray-700">
                  <colgroup>
                    <col style={{ width: "320px" }} />
                    <col style={{ width: "260px" }} />
                    <col style={{ width: "220px" }} />
                    <col style={{ width: "100px" }} />
                    <col style={{ width: "240px" }} />
                  </colgroup>
                  <thead className="bg-slate-100 text-sm font-semibold text-slate-700">
                    <tr className="border-b border-slate-200">
                      <th className="h-12 px-4 text-left">钢厂 / 供应商</th>
                      <th className="h-12 px-4 text-left">需方 / 合同</th>
                      <th className="h-12 px-4 text-left">来源清单 / 时间</th>
                      <th className="h-12 px-4 text-right">商品项数</th>
                      <th className="h-12 px-4 text-center">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr
                        key={row.id}
                        className="h-20 border-b border-slate-200 last:border-b-0 transition-colors hover:bg-slate-50"
                      >
                        <td className="px-4 align-middle">
                          <div
                            className="truncate text-base font-bold text-gray-900"
                            title={row.factoryName}
                          >
                            {row.factoryName}
                          </div>
                          <div
                            className="mt-1 truncate text-sm text-gray-600"
                            title={row.supplierNameSnapshot || "—"}
                          >
                            {row.supplierNameSnapshot || "—"}
                          </div>
                        </td>
                        <td className="px-4 align-middle">
                          <div
                            className="truncate text-sm font-medium text-gray-700"
                            title={row.buyerNameSnapshot || "—"}
                          >
                            {row.buyerNameSnapshot || "—"}
                          </div>
                          <div
                            className="mt-1 truncate text-xs text-gray-400"
                            title={`合同：${row.contractNoSnapshot || "—"}`}
                          >
                            合同：{row.contractNoSnapshot || "—"}
                          </div>
                        </td>
                        <td className="px-4 align-middle">
                          <div
                            className="truncate text-sm font-medium text-gray-700"
                            title={row.listNameSnapshot || "—"}
                          >
                            {row.listNameSnapshot || "—"}
                          </div>
                          <div
                            className="mt-1 truncate text-xs text-gray-400"
                            title={formatHoldOrderDateTime(row.createdAt)}
                          >
                            {formatHoldOrderDateTime(row.createdAt)}
                          </div>
                        </td>
                        <td className="px-4 text-right align-middle">
                          <div
                            className="truncate text-sm tabular-nums text-gray-900"
                            title={String(row.itemCount)}
                          >
                            {row.itemCount}
                          </div>
                        </td>
                        <td className="px-4 align-middle">
                          <div className="flex items-center justify-center gap-2 whitespace-nowrap">
                            <Button
                              asChild
                              variant="outline"
                              className="h-8 rounded-full px-3 text-xs font-semibold"
                            >
                              <Link href={`/favorites/hold-orders/${row.id}`}>查看</Link>
                            </Button>
                            <Button
                              asChild
                              variant="outline"
                              className="h-8 rounded-full px-3 text-xs font-semibold"
                            >
                              <Link href={buildInventoryHref(row)}>进入库存</Link>
                            </Button>
                            <Button
                              variant="outline"
                              onClick={() => void handleDelete(row.id)}
                              disabled={deletingId === row.id}
                              className="h-8 rounded-full border-red-200 px-3 text-xs font-semibold text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                              {deletingId === row.id ? "删除中..." : "删除"}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
