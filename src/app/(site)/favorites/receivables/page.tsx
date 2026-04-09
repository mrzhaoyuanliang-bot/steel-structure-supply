// src/app/(site)/favorites/receivables/page.tsx
"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, Loader2, Plus, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  formatSettlementAmount,
  formatSettlementDate,
  getPaymentMethodLabel,
  getPaymentRecordStatusLabel,
  getPaymentRecordStatusTone,
} from "@/lib/settlement-order-format";
import type { PaymentRecordListRow } from "@/types/payment-record";

export default function ReceivablesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const settlementOrderId = Number(searchParams.get("settlementOrderId") || 0);
  const [items, setItems] = useState<PaymentRecordListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const query = new URLSearchParams();
        if (settlementOrderId > 0) {
          query.set("settlementOrderId", String(settlementOrderId));
        }
        const res = await fetch(`/api/payment-records?${query.toString()}`, { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/favorites");
          return;
        }
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !Array.isArray(json?.items)) {
          throw new Error(json?.msg || "回款列表加载失败");
        }
        setItems(json.items as PaymentRecordListRow[]);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "回款列表加载失败");
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, [router, settlementOrderId]);

  const handleDelete = async (item: PaymentRecordListRow) => {
    if (deletingId || item.status === "REVERSED") return;
    const shouldDelete = item.status === "DRAFT";
    const confirmText = shouldDelete
      ? `确认删除回款单 ${item.paymentNo} 吗？删除后不可恢复。`
      : `确认冲销回款单 ${item.paymentNo} 吗？冲销后该金额不再计入已回款。`;
    if (!window.confirm(confirmText)) return;
    const reason = shouldDelete ? null : window.prompt("请填写冲销原因：", "");
    if (!shouldDelete && reason === null) return;

    try {
      setDeletingId(item.id);
      const res = await fetch(
        shouldDelete ? `/api/payment-records/${item.id}` : `/api/payment-records/${item.id}?action=reverse`,
        shouldDelete
          ? { method: "DELETE" }
          : {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ reason }),
            }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || (shouldDelete ? "删除回款单失败" : "冲销回款单失败"));
      }
      if (shouldDelete) {
        setItems((current) => current.filter((currentItem) => currentItem.id !== item.id));
        toast.success("回款单已删除");
      } else {
        setItems((current) =>
          current.map((currentItem) =>
            currentItem.id === item.id ? { ...currentItem, status: "REVERSED" } : currentItem
          )
        );
        toast.success("回款单已冲销");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "处理回款单失败");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-3xl font-extrabold text-gray-900">回款列表</h1>
              <p className="mt-2 text-sm text-gray-500">
                {settlementOrderId > 0 ? `当前仅展示结算单 #${settlementOrderId} 的回款记录。` : "集中查看所有回款记录。"}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              {settlementOrderId > 0 ? (
                <Button
                  onClick={() => router.push(`/favorites/payment-records/create?settlementOrderId=${settlementOrderId}`)}
                  className="h-9 rounded-full px-4 text-sm font-semibold"
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  新增回款
                </Button>
              ) : null}
              <Button
                variant="outline"
                onClick={() =>
                  router.push(
                    settlementOrderId > 0
                      ? `/favorites/settlement-orders/${settlementOrderId}`
                      : "/me/sales-documents"
                  )
                }
                className="h-9 rounded-full px-4 text-sm font-semibold"
              >
                <ChevronLeft className="mr-1 h-4 w-4" />
                返回
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        {loading ? (
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载回款列表...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center shadow-sm">
            <div className="text-xl font-bold text-gray-900">暂无回款记录</div>
            <div className="mt-3 text-sm text-gray-500">保存回款单后，这里会自动展示最新回款记录。</div>
            {settlementOrderId > 0 ? (
              <Button
                onClick={() => router.push(`/favorites/payment-records/create?settlementOrderId=${settlementOrderId}`)}
                className="mt-5 h-10 rounded-full px-5 text-sm font-semibold"
              >
                新增回款
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
            <div className="hidden grid-cols-[1.1fr_1fr_120px_140px_1fr_180px_110px] bg-slate-50 px-5 py-3 text-sm font-semibold text-slate-700 md:grid">
              <div>回款单号 / 客户</div>
              <div>关联结算</div>
              <div>回款日期</div>
              <div>收款方式</div>
              <div>账户 / 备注</div>
              <div className="text-right">本次回款</div>
              <div className="text-right">操作</div>
            </div>
            <div className="divide-y divide-gray-100">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="grid gap-4 px-5 py-4 transition-colors hover:bg-slate-50/80 md:grid-cols-[1.1fr_1fr_120px_140px_1fr_180px_110px] md:items-center"
                >
                  <button
                    type="button"
                    onClick={() => router.push(`/favorites/payment-records/${item.id}`)}
                    className="contents text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="text-base font-bold text-gray-900">{item.paymentNo}</div>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold ${getPaymentRecordStatusTone(
                            item.status
                          )}`}
                        >
                          {getPaymentRecordStatusLabel(item.status)}
                        </span>
                      </div>
                      <div className="mt-1 text-sm text-gray-600">{item.customerName || "—"}</div>
                    </div>
                    <div className="text-sm text-gray-600">
                      <div>结算单：{item.settlementNo || "—"}</div>
                      <div className="mt-1 text-xs text-gray-400">合同：{item.contractNo || "—"}</div>
                    </div>
                    <div className="text-sm text-gray-600">{formatSettlementDate(item.paymentDate)}</div>
                    <div className="text-sm text-gray-600">{getPaymentMethodLabel(item.paymentMethod)}</div>
                    <div className="text-sm text-gray-600">
                      <div>{item.accountName || "—"}</div>
                      <div className="mt-1 text-xs text-gray-400">{item.remark || "—"}</div>
                    </div>
                    <div className="text-left md:text-right">
                      <div className="text-[11px] tracking-wide text-gray-400">本次回款</div>
                      <div className="mt-1 text-2xl font-black tabular-nums text-gray-900">
                        {formatSettlementAmount(item.amount)}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center justify-start md:justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void handleDelete(item)}
                      disabled={deletingId === item.id || item.status === "REVERSED"}
                      className="h-9 rounded-full border-red-200 px-3 text-sm font-semibold text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="mr-1.5 h-4 w-4" />
                      {deletingId === item.id
                        ? "处理中..."
                        : item.status === "DRAFT"
                          ? "删除草稿"
                          : item.status === "POSTED"
                            ? "冲销回款"
                            : "已冲销"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
