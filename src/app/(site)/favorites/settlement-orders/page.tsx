// src/app/(site)/favorites/settlement-orders/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  formatSettlementAmount,
  formatSettlementDate,
  formatSettlementWeight,
  getSettlementPaymentStatusLabel,
  getSettlementStatusLabel,
} from "@/lib/settlement-order-format";
import type { SettlementOrderListRow } from "@/types/settlement-order";

export default function SettlementOrdersPage() {
  const router = useRouter();
  const [rows, setRows] = useState<SettlementOrderListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadRows = useCallback(async () => {
    try {
      setLoading(true);
      const query = keyword.trim() ? `?keyword=${encodeURIComponent(keyword.trim())}` : "";
      const res = await fetch(`/api/settlement-orders${query}`, { cache: "no-store" });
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
      setRows(json?.ok && Array.isArray(json?.items) ? (json.items as SettlementOrderListRow[]) : []);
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
    if (!window.confirm("确认删除这张结算单吗？删除后不可恢复。")) return;

    try {
      setDeletingId(id);
      const res = await fetch(`/api/settlement-orders/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "删除失败");
      }
      toast.success("结算单已删除");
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
            <h1 className="text-3xl font-extrabold text-gray-900">结算单</h1>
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
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        <div className="mb-4 rounded-3xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 md:flex-row">
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索单号 / 客户 / 来源发货单"
              className="h-11 flex-1 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
            />
            <Button onClick={() => void loadRows()} className="h-11 rounded-full px-5 text-sm font-semibold">
              查询
            </Button>
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
          <div className="p-4 md:p-5">
            {loading ? (
              <div className="flex items-center justify-center gap-3 py-16 text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                正在加载结算单...
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-12 text-center text-sm text-gray-400">
                暂无结算单。
              </div>
            ) : (
              <div className="space-y-3">
                {rows.map((row) => (
                  <div key={row.id} className="rounded-2xl border border-gray-200 p-4">
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                      <div className="min-w-0">
                        <div className="text-base font-bold text-gray-900">
                          {row.settlementNo} {row.customerName ? `· ${row.customerName}` : ""}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-3 text-sm text-gray-500">
                          <span>日期：{formatSettlementDate(row.createdAt)}</span>
                          <span>来源合同：{row.contractNo || "—"}</span>
                          <span>总重量：{formatSettlementWeight(row.totalWeight)}</span>
                          <span>货款：{formatSettlementAmount(row.cargoAmount)}</span>
                          <span>费用：{formatSettlementAmount(row.totalFees)}</span>
                          <span>应收：{formatSettlementAmount(row.totalAmount)}</span>
                          <span>状态：{getSettlementStatusLabel(row.status)}</span>
                          <span>回款：{getSettlementPaymentStatusLabel(row.paymentStatus)}</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-3">
                        <Button asChild variant="outline" className="h-9 rounded-full px-4 text-sm font-semibold">
                          <Link href={`/favorites/settlement-orders/${row.id}`}>查看</Link>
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
