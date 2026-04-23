// src/app/(site)/favorites/delivery-orders/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { formatDeliveryOrderDateTime } from "@/lib/delivery-order-format";
import { getDeliveryOrderStatusLabel } from "@/lib/delivery-order-status";
import type { DeliveryOrderListRow } from "@/types/delivery-order";

export default function DeliveryOrdersPage() {
  const router = useRouter();
  const [rows, setRows] = useState<DeliveryOrderListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadRows = useCallback(async () => {
    try {
      setLoading(true);
      const query = keyword.trim() ? `?keyword=${encodeURIComponent(keyword.trim())}` : "";
      const res = await fetch(`/api/delivery-orders${query}`, { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/favorites");
        return;
      }
      if (res.status === 403) {
        toast.error("当前账号未开通留货清单");
        router.replace("/favorites");
        return;
      }

      const json = await res.json().catch(() => ({}));
      setRows(json?.ok && Array.isArray(json?.items) ? (json.items as DeliveryOrderListRow[]) : []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [keyword, router]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  const handleDelete = async (id: number) => {
    if (deletingId === id) return;
    if (!window.confirm("确认删除这张发货单吗？删除后不可恢复。")) return;

    try {
      setDeletingId(id);
      const res = await fetch(`/api/delivery-orders/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "删除失败");
      }

      toast.success("发货单已删除");
      setRows((prev) => prev.filter((item) => item.id !== id));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="hidden items-center justify-between gap-3 md:flex">
            <h1 className="text-3xl font-extrabold text-gray-900">发货单</h1>
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                onClick={() => router.push("/favorites/hold-orders")}
                className="h-8 rounded-full px-3 text-xs font-semibold"
              >
                选择装车来源
              </Button>
              <Button
                variant="outline"
                onClick={() => router.push("/me/sales-documents")}
                className="h-8 rounded-full px-3 text-xs font-semibold"
              >
                <ChevronLeft className="mr-1 h-3 w-3" />
                返回销售单据
              </Button>
            </div>
          </div>

          <div className="md:hidden">
            <div className="rounded-[28px] border border-gray-100 bg-gradient-to-b from-white to-gray-50/70 px-5 py-6 shadow-sm">
              <div className="text-center">
                <h1 className="text-[30px] font-extrabold tracking-tight text-gray-900">发货单</h1>
              </div>
              <div className="mt-5 flex items-center justify-center gap-3">
                <Button
                  variant="outline"
                  onClick={() => router.push("/favorites/hold-orders")}
                  className="h-11 rounded-full px-5 text-base font-semibold shadow-sm"
                >
                  选择装车来源
                </Button>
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
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        <div className="mb-4 rounded-3xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 md:flex-row">
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索单号 / 客户 / 收货人 / 电话 / 车号"
              className="h-11 flex-1 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
            />
            <Button
              onClick={() => void loadRows()}
              className="h-11 rounded-full px-5 text-sm font-semibold"
            >
              查询
            </Button>
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
          <div className="p-4 md:p-5">
            {loading ? (
              <div className="flex items-center justify-center gap-3 py-16 text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                正在加载发货单...
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-12 text-center text-sm text-gray-400">
                暂无发货单。
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-gray-200">
                <div className="hidden grid-cols-[1.1fr_1fr_150px_160px_140px_180px] bg-slate-50 px-5 py-3 text-sm font-semibold text-slate-700 md:grid">
                  <div>发货单号 / 客户</div>
                  <div>收货信息</div>
                  <div>车号</div>
                  <div>发货时间</div>
                  <div className="text-right">总重量</div>
                  <div className="text-right">状态 / 操作</div>
                </div>
                <div className="divide-y divide-gray-100">
                  {rows.map((row) => (
                    <div
                      key={row.id}
                      className="grid gap-4 px-5 py-4 transition-colors hover:bg-slate-50/80 md:grid-cols-[1.1fr_1fr_150px_160px_140px_180px] md:items-center"
                    >
                      <div className="min-w-0">
                        <div className="text-base font-bold text-gray-900">{row.deliveryNo}</div>
                        <div className="mt-1 text-sm text-gray-600">
                          {row.customerNameSnapshot || "—"}
                        </div>
                      </div>
                      <div className="text-sm text-gray-600">
                        <div>{row.consigneeName || "—"}</div>
                        <div className="mt-1 text-xs text-gray-400">
                          {row.consigneePhone || "—"}
                        </div>
                      </div>
                      <div className="text-sm text-gray-600">{row.truckPlate || "—"}</div>
                      <div className="text-sm text-gray-600">
                        {formatDeliveryOrderDateTime(row.deliveryDate)}
                      </div>
                      <div className="text-sm font-semibold tabular-nums text-gray-900 md:text-right">
                        {row.totalWeightTon != null ? `${row.totalWeightTon}吨` : "—"}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 md:justify-end">
                        <span className="inline-flex items-center rounded-full border border-gray-200 px-2.5 py-1 text-xs font-bold text-gray-700">
                          {getDeliveryOrderStatusLabel(row.status)}
                        </span>
                        <Button
                          asChild
                          variant="outline"
                          className="h-8 rounded-full px-3 text-xs font-semibold"
                        >
                          <Link href={`/favorites/delivery-orders/${row.id}`}>查看</Link>
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => void handleDelete(row.id)}
                          disabled={deletingId === row.id}
                          className="h-8 rounded-full border-red-200 px-3 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          {deletingId === row.id ? "删除中..." : "删除"}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
