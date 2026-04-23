"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  formatSettlementAmount,
  formatSettlementDate,
  getPaymentMethodLabel,
  getPaymentRecordStatusLabel,
} from "@/lib/settlement-order-format";
import type { PaymentRecordListRow } from "@/types/payment-record";

export default function PaymentRecordListPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const contractId = Number(searchParams.get("contractId") || 0);
  const settlementOrderId = Number(searchParams.get("settlementOrderId") || 0);

  const [items, setItems] = useState<PaymentRecordListRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const run = async () => {
      try {
        setLoading(true);
        const query = new URLSearchParams({ page: "1", pageSize: "200" });
        if (contractId > 0) query.set("contractId", String(contractId));
        if (settlementOrderId > 0) query.set("settlementOrderId", String(settlementOrderId));
        const res = await fetch(`/api/payment-records?${query.toString()}`, {
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !Array.isArray(json?.items)) {
          throw new Error(json?.msg || "回款单列表加载失败");
        }
        if (!alive) return;
        setItems(json.items as PaymentRecordListRow[]);
      } catch (error) {
        if (!alive) return;
        setItems([]);
        toast.error(error instanceof Error ? error.message : "回款单列表加载失败");
      } finally {
        if (alive) setLoading(false);
      }
    };

    void run();
    return () => {
      alive = false;
    };
  }, [contractId, settlementOrderId]);

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-3xl font-extrabold text-gray-900">回款单列表</h1>
              <p className="mt-2 text-sm text-gray-500">
                {contractId > 0
                  ? "显示当前合同下全部回款单，点击可进入详情。"
                  : settlementOrderId > 0
                    ? "显示当前结算单下全部回款单，点击可进入详情。"
                    : "显示当前筛选条件下的全部回款单。"}
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() => router.back()}
              className="h-9 rounded-full px-4 text-sm font-semibold"
            >
              <ChevronLeft className="mr-1 h-4 w-4" />
              返回
            </Button>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        {loading ? (
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载回款单列表...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center text-sm text-gray-400 shadow-sm">
            当前条件下暂无回款单。
          </div>
        ) : (
          <section className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-base font-semibold text-gray-900">回款单列表</div>
                <div className="mt-1 text-sm text-gray-500">共 {items.length} 张</div>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {items.map((item) => (
                <Link
                  key={item.id}
                  href={`/favorites/payment-records/${item.id}`}
                  className="block rounded-2xl border border-gray-200 px-4 py-4 transition-colors hover:border-gray-300 hover:bg-gray-50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-lg font-semibold text-gray-900">
                          {item.paymentNo}
                        </span>
                        <span className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-600">
                          {getPaymentRecordStatusLabel(item.status)}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600">
                        <span>关联结算单：{item.settlementNo || "—"}</span>
                        <span>客户：{item.customerName || "—"}</span>
                        <span>收款日期：{formatSettlementDate(item.paymentDate)}</span>
                        <span>收款方式：{getPaymentMethodLabel(item.paymentMethod)}</span>
                        <span>本次收款：{formatSettlementAmount(item.amount)}</span>
                      </div>
                    </div>
                    <div className="text-sm font-medium text-gray-500">查看详情</div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
