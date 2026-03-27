"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, Loader2, Plus } from "lucide-react";
import Link from "next/link";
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
          <div className="space-y-4">
            {items.map((item) => (
              <Link
                key={item.id}
                href={`/favorites/payment-records/${item.id}`}
                className="block rounded-3xl border border-gray-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="text-lg font-bold text-gray-900">{item.paymentNo}</div>
                      <span
                        className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${getPaymentRecordStatusTone(
                          item.status
                        )}`}
                      >
                        {getPaymentRecordStatusLabel(item.status)}
                      </span>
                    </div>
                    <div className="mt-2 text-sm text-gray-500">
                      结算单：{item.settlementNo || "—"} {item.contractNo ? `· 合同：${item.contractNo}` : ""}
                    </div>
                    <div className="mt-1 text-sm text-gray-500">客户：{item.customerName || "—"}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-gray-500">本次回款</div>
                    <div className="mt-1 text-2xl font-black text-gray-900">{formatSettlementAmount(item.amount)}</div>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-4">
                  <div className="rounded-2xl bg-gray-50 px-4 py-3 text-sm text-gray-700">
                    回款日期：{formatSettlementDate(item.paymentDate)}
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3 text-sm text-gray-700">
                    收款方式：{getPaymentMethodLabel(item.paymentMethod)}
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3 text-sm text-gray-700">
                    收款账户：{item.accountName || "—"}
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3 text-sm text-gray-700">
                    备注：{item.remark || "—"}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
