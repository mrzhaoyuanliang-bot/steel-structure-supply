// src/app/(site)/favorites/receivables/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Loader2, Plus, ReceiptText, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  formatSettlementAmount,
  formatSettlementDate,
  getPaymentTypeLabel,
  getPaymentMethodLabel,
  getPaymentRecordStatusLabel,
  getPaymentRecordStatusTone,
} from "@/lib/settlement-order-format";
import type { PaymentRecordListRow } from "@/types/payment-record";

export default function ReceivablesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const settlementOrderId = Number(searchParams.get("settlementOrderId") || 0);
  const contractId = Number(searchParams.get("contractId") || 0);
  const [items, setItems] = useState<PaymentRecordListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const summary = useMemo(() => {
    return items.reduce(
      (acc, item) => {
        acc.totalAmount += Number(item.amount || 0);
        if (item.status === "REVERSED") {
          acc.reversedCount += 1;
        } else {
          acc.activeCount += 1;
        }
        return acc;
      },
      {
        totalAmount: 0,
        activeCount: 0,
        reversedCount: 0,
      }
    );
  }, [items]);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const query = new URLSearchParams();
        if (settlementOrderId > 0) {
          query.set("settlementOrderId", String(settlementOrderId));
        }
        if (contractId > 0) {
          query.set("contractId", String(contractId));
        }
        const res = await fetch(`/api/payment-records?${query.toString()}`, { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/favorites");
          return;
        }
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !Array.isArray(json?.items)) {
          throw new Error(json?.msg || "收款列表加载失败");
        }
        setItems(json.items as PaymentRecordListRow[]);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "收款列表加载失败");
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, [contractId, router, settlementOrderId]);

  const handleDelete = async (item: PaymentRecordListRow) => {
    if (deletingId || item.status === "REVERSED") return;
    const shouldDelete = item.status === "DRAFT";
    const confirmText = shouldDelete
      ? `确认删除收款单 ${item.paymentNo} 吗？删除后不可恢复。`
      : `确认冲销收款单 ${item.paymentNo} 吗？冲销后该金额不再计入已收款。`;
    if (!window.confirm(confirmText)) return;
    const reason = shouldDelete ? null : window.prompt("请填写冲销原因：", "");
    if (!shouldDelete && reason === null) return;

    try {
      setDeletingId(item.id);
      const res = await fetch(
        shouldDelete
          ? `/api/payment-records/${item.id}`
          : `/api/payment-records/${item.id}?action=reverse`,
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
        throw new Error(json?.msg || (shouldDelete ? "删除收款单失败" : "冲销收款单失败"));
      }
      if (shouldDelete) {
        setItems((current) => current.filter((currentItem) => currentItem.id !== item.id));
        toast.success("收款单已删除");
      } else {
        setItems((current) =>
          current.map((currentItem) =>
            currentItem.id === item.id ? { ...currentItem, status: "REVERSED" } : currentItem
          )
        );
        toast.success("收款单已冲销");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "处理收款单失败");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="rounded-[28px] border border-gray-100 bg-gradient-to-b from-white via-white to-gray-50/90 px-5 py-5 shadow-sm md:px-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 shadow-inner">
                    <ReceiptText className="h-5 w-5" />
                  </div>
                  <div>
                    <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">
                      收款列表
                    </h1>
                    <p className="mt-1 text-sm text-gray-500">
                      {settlementOrderId > 0
                        ? `当前仅展示结算单 #${settlementOrderId} 的收款记录。`
                        : "集中查看所有收款记录。"}
                      {contractId > 0 ? `当前仅展示合同 #${contractId} 的收款记录。` : null}
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                {settlementOrderId > 0 || contractId > 0 ? (
                  <Button
                    onClick={() =>
                      router.push(
                        settlementOrderId > 0
                          ? `/favorites/payment-records/create?settlementOrderId=${settlementOrderId}`
                          : `/favorites/payment-records/create?contractId=${contractId}`
                      )
                    }
                    className="h-10 rounded-full px-4 text-sm font-semibold shadow-sm"
                  >
                    <Plus className="mr-1.5 h-4 w-4" />
                    新增收款
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  onClick={() =>
                    router.push(
                      settlementOrderId > 0
                        ? `/favorites/settlement-orders/${settlementOrderId}`
                        : contractId > 0
                          ? `/favorites/contracts/${contractId}`
                          : "/me/sales-documents"
                    )
                  }
                  className="h-10 rounded-full px-4 text-sm font-semibold shadow-sm"
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  返回
                </Button>
              </div>
            </div>

            <div className="mt-5 grid gap-3 md:grid-cols-3">
              <div className="rounded-2xl border border-gray-100 bg-white/80 px-4 py-3">
                <div className="text-xs font-medium tracking-wide text-gray-500">收款单数量</div>
                <div className="mt-1 text-2xl font-black tabular-nums text-gray-900">
                  {items.length}
                </div>
                <div className="mt-1 text-xs text-gray-400">当前列表已加载的全部单据</div>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-white/80 px-4 py-3">
                <div className="text-xs font-medium tracking-wide text-gray-500">有效收款单</div>
                <div className="mt-1 text-2xl font-black tabular-nums text-gray-900">
                  {summary.activeCount}
                </div>
                <div className="mt-1 text-xs text-gray-400">已冲销 {summary.reversedCount} 笔</div>
              </div>
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 px-4 py-3">
                <div className="text-xs font-medium tracking-wide text-emerald-700">
                  列表收款总额
                </div>
                <div className="mt-1 text-2xl font-black tabular-nums text-gray-900">
                  {formatSettlementAmount(summary.totalAmount)}
                </div>
                <div className="mt-1 text-xs text-emerald-700/80">用于快速核对当前筛选范围</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        {loading ? (
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载收款列表...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center shadow-sm">
            <div className="text-xl font-bold text-gray-900">暂无收款记录</div>
            <div className="mt-3 text-sm text-gray-500">
              保存收款单后，这里会自动展示最新收款记录。
            </div>
            {settlementOrderId > 0 || contractId > 0 ? (
              <Button
                onClick={() =>
                  router.push(
                    settlementOrderId > 0
                      ? `/favorites/payment-records/create?settlementOrderId=${settlementOrderId}`
                      : `/favorites/payment-records/create?contractId=${contractId}`
                  )
                }
                className="mt-5 h-10 rounded-full px-5 text-sm font-semibold"
              >
                新增收款
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <div
                key={item.id}
                className="overflow-hidden rounded-[28px] border border-gray-200 bg-white shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="flex flex-col gap-5 px-5 py-5 md:px-6">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <button
                      type="button"
                      onClick={() => router.push(`/favorites/payment-records/${item.id}`)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="text-lg font-black tracking-tight text-gray-900">
                          {item.paymentNo}
                        </div>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold ${getPaymentRecordStatusTone(
                            item.status
                          )}`}
                        >
                          {getPaymentRecordStatusLabel(item.status)}
                        </span>
                      </div>
                      <div className="mt-2 text-sm text-gray-600">{item.customerName || "—"}</div>
                    </button>

                    <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 px-4 py-3 lg:min-w-[230px]">
                      <div className="text-[11px] font-medium tracking-[0.16em] text-emerald-700">
                        本次收款
                      </div>
                      <div className="mt-1 text-3xl font-black tabular-nums tracking-tight text-gray-900">
                        {formatSettlementAmount(item.amount)}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => router.push(`/favorites/payment-records/${item.id}`)}
                    className="grid gap-3 text-left md:grid-cols-2 xl:grid-cols-4"
                  >
                    <div className="rounded-2xl bg-gray-50 px-4 py-3">
                      <div className="text-[11px] font-medium tracking-wide text-gray-400">
                        关联合同 / 结算
                      </div>
                      <div className="mt-1 text-sm font-semibold text-gray-900">
                        {item.contractNo || "—"}
                      </div>
                      <div className="mt-1 text-xs text-gray-500">
                        结算单：{item.settlementNo || "—"}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-gray-50 px-4 py-3">
                      <div className="text-[11px] font-medium tracking-wide text-gray-400">
                        收款信息
                      </div>
                      <div className="mt-1 text-sm font-semibold text-gray-900">
                        {formatSettlementDate(item.paymentDate)}
                      </div>
                      <div className="mt-1 text-xs text-gray-500">
                        {getPaymentMethodLabel(item.paymentMethod)}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-gray-50 px-4 py-3">
                      <div className="text-[11px] font-medium tracking-wide text-gray-400">
                        款项类型
                      </div>
                      <div className="mt-1 text-sm font-semibold text-gray-900">
                        {getPaymentTypeLabel(item.paymentType)}
                      </div>
                      <div className="mt-1 text-xs text-gray-500">{item.accountName || "—"}</div>
                    </div>

                    <div className="rounded-2xl bg-gray-50 px-4 py-3">
                      <div className="text-[11px] font-medium tracking-wide text-gray-400">
                        备注
                      </div>
                      <div className="mt-1 text-sm font-semibold text-gray-900">
                        {item.remark || "—"}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center justify-end border-t border-dashed border-gray-200 pt-4">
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
                            ? "冲销收款"
                            : "已冲销"}
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
