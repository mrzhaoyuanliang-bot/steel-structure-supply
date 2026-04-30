"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, Loader2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import {
  formatSettlementAmount,
  formatSettlementDate,
  getPaymentMethodLabel,
  getPaymentRecordStatusLabel,
  getPaymentRecordStatusTone,
  getSettlementPaymentStatusTone,
} from "@/lib/settlement-order-format";
import type {
  PurchasePaymentRecordDetail,
  PurchasePaymentRecordListRow,
} from "@/types/purchase-payment-record";

function getPurchasePaymentStatusLabel(status: "UNPAID" | "PARTIAL" | "PAID") {
  switch (status) {
    case "PAID":
      return "已付款";
    case "PARTIAL":
      return "部分付款";
    case "UNPAID":
    default:
      return "未付款";
  }
}

export default function PurchasePaymentRecordDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [record, setRecord] = useState<PurchasePaymentRecordDetail | null>(null);
  const [relatedRecords, setRelatedRecords] = useState<PurchasePaymentRecordListRow[]>([]);
  const [loadingRelatedRecords, setLoadingRelatedRecords] = useState(false);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let alive = true;
    const run = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/purchase-payment-records/${params.id}`, {
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.record) {
          throw new Error(json?.msg || "付款单加载失败");
        }
        if (alive) setRecord(json.record as PurchasePaymentRecordDetail);
      } catch (error) {
        if (alive) {
          toast.error(error instanceof Error ? error.message : "付款单加载失败");
        }
      } finally {
        if (alive) setLoading(false);
      }
    };
    void run();
    return () => {
      alive = false;
    };
  }, [params.id]);

  useEffect(() => {
    if (!record?.purchaseOrderId) {
      setRelatedRecords([]);
      return;
    }

    let alive = true;
    const loadRelatedRecords = async () => {
      try {
        setLoadingRelatedRecords(true);
        const query = new URLSearchParams({
          purchaseOrderId: String(record.purchaseOrderId),
        });
        const res = await fetch(`/api/purchase-payment-records?${query.toString()}`, {
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok || json?.ok === false || !Array.isArray(json?.items)) {
          throw new Error(json?.msg || "加载付款单列表失败");
        }
        setRelatedRecords(json.items as PurchasePaymentRecordListRow[]);
      } catch (error) {
        if (!alive) return;
        setRelatedRecords([]);
        toast.error(error instanceof Error ? error.message : "加载付款单列表失败");
      } finally {
        if (alive) setLoadingRelatedRecords(false);
      }
    };

    void loadRelatedRecords();
    return () => {
      alive = false;
    };
  }, [record?.purchaseOrderId]);

  const handleDelete = async () => {
    if (!record || deleting) return;
    if (!window.confirm(`确认删除付款单 ${record.paymentNo} 吗？删除后不可恢复。`)) return;

    try {
      setDeleting(true);
      const res = await fetch(`/api/purchase-payment-records/${record.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "删除付款单失败");
      }
      toast.success("付款单已删除");
      router.push(
        record.purchaseOrderId
          ? `/favorites/purchase-payment-records?purchaseOrderId=${record.purchaseOrderId}`
          : "/favorites/purchase-payment-records"
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除付款单失败");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-gray-50 pb-16">
        <div className="gxt-container px-4 py-10 md:px-8">
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载付款单...
          </div>
        </div>
      </main>
    );
  }

  if (!record) {
    return (
      <main className="min-h-screen bg-gray-50 pb-16">
        <div className="gxt-container px-4 py-10 md:px-8">
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center text-sm text-gray-400 shadow-sm">
            未找到该付款记录。
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-3xl font-extrabold text-gray-900">付款单</h1>
              <p className="mt-2 text-sm text-gray-500">
                查看本次供应商付款信息，以及自动核对后的应付状态。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                onClick={() =>
                  router.push(
                    record.purchaseOrderId
                      ? `/favorites/payables/${record.purchaseOrderId}`
                      : "/favorites"
                  )
                }
                className="h-9 rounded-full px-4 text-sm font-semibold"
              >
                <ChevronLeft className="mr-1 h-4 w-4" />
                返回
              </Button>
              <Button
                variant="outline"
                onClick={handleDelete}
                disabled={deleting}
                className="h-9 rounded-full border-red-200 px-4 text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                <Trash2 className="mr-1.5 h-4 w-4" />
                {deleting ? "删除中..." : "删除付款单"}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        <div className="space-y-5">
          <DocumentFlowSection docType="purchasePayment" docId={record.id} />

          {record.purchaseOrderId ? (
            <section className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-base font-semibold text-gray-900">本应付款付款单</div>
                  <div className="mt-1 text-sm text-gray-500">
                    显示进货单 {record.purchaseNo || "—"} 下的全部付款单，点击可进入详情。
                  </div>
                </div>
                <div className="text-sm font-semibold text-gray-400">
                  共 {relatedRecords.length} 张
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {loadingRelatedRecords ? (
                  <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-sm text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    正在加载付款单列表...
                  </div>
                ) : relatedRecords.length > 0 ? (
                  relatedRecords.map((item) => {
                    const isCurrent = item.id === record.id;
                    const content = (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-lg font-semibold text-gray-900">
                              {item.paymentNo}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                isCurrent
                                  ? "border border-amber-200 bg-amber-50 text-amber-700"
                                  : "border border-gray-200 bg-white text-gray-600"
                              }`}
                            >
                              {isCurrent ? "当前查看" : getPaymentRecordStatusLabel(item.status)}
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600">
                            <span>付款日期：{formatSettlementDate(item.paymentDate)}</span>
                            <span>付款方式：{getPaymentMethodLabel(item.paymentMethod)}</span>
                            <span>本次付款：{formatSettlementAmount(item.amount)}</span>
                          </div>
                        </div>
                        <div className="text-sm font-medium text-gray-500">
                          {isCurrent ? "当前页" : "查看详情"}
                        </div>
                      </div>
                    );

                    if (isCurrent) {
                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-amber-200 bg-amber-50/50 px-4 py-4"
                        >
                          {content}
                        </div>
                      );
                    }

                    return (
                      <Link
                        key={item.id}
                        href={`/favorites/purchase-payment-records/${item.id}`}
                        className="block rounded-2xl border border-gray-200 px-4 py-4 transition-colors hover:border-gray-300 hover:bg-gray-50"
                      >
                        {content}
                      </Link>
                    );
                  })
                ) : (
                  <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-400">
                    当前应付下暂无其他付款单。
                  </div>
                )}
              </div>
            </section>
          ) : null}

          <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-sm text-gray-500">付款单号</div>
                <div className="mt-1 text-2xl font-extrabold tracking-tight text-gray-900">
                  {record.paymentNo}
                </div>
                <div className="mt-2 text-sm text-gray-500">
                  关联进货单 {record.purchaseNo || "—"} · 供应商 {record.supplierName || "—"}
                </div>
              </div>
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${getPaymentRecordStatusTone(
                  record.status
                )}`}
              >
                {getPaymentRecordStatusLabel(record.status)}
              </span>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
                <div className="text-xs text-gray-500">付款日期</div>
                <div className="mt-2 text-base font-semibold text-gray-900">
                  {formatSettlementDate(record.paymentDate)}
                </div>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
                <div className="text-xs text-gray-500">付款方式</div>
                <div className="mt-2 text-base font-semibold text-gray-900">
                  {getPaymentMethodLabel(record.paymentMethod)}
                </div>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
                <div className="text-xs text-gray-500">本次付款</div>
                <div className="mt-2 text-base font-semibold text-gray-900">
                  {formatSettlementAmount(record.amount)}
                </div>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
                <div className="text-xs text-gray-500">付款状态</div>
                <div className="mt-2">
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${getSettlementPaymentStatusTone(
                      record.paymentStatus
                    )}`}
                  >
                    {getPurchasePaymentStatusLabel(record.paymentStatus)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="text-base font-bold text-gray-900">付款摘要</div>
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
                <div className="text-xs text-gray-500">货款应付</div>
                <div className="mt-2 text-base font-semibold text-gray-900">
                  {formatSettlementAmount(record.payableCargoAmount)}
                </div>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
                <div className="text-xs text-gray-500">费用合计</div>
                <div className="mt-2 text-base font-semibold text-gray-900">
                  {formatSettlementAmount(record.payableFeeAmount)}
                </div>
              </div>
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-4">
                <div className="text-xs text-emerald-700">累计已付</div>
                <div className="mt-2 text-base font-semibold text-gray-900">
                  {formatSettlementAmount(record.paidAmount)}
                </div>
              </div>
              <div className="rounded-2xl border border-rose-100 bg-rose-50 px-4 py-4">
                <div className="text-xs text-rose-700">剩余未付</div>
                <div className="mt-2 text-base font-semibold text-gray-900">
                  {formatSettlementAmount(record.unpaidAmount)}
                </div>
              </div>
            </div>

            {record.acceptedShortfallAmount > 0 ? (
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-800">
                已登记结清调整 {formatSettlementAmount(record.acceptedShortfallAmount)}
                {record.shortfallRemark ? `，说明：${record.shortfallRemark}` : ""}
              </div>
            ) : null}

            {record.remark ? (
              <div className="mt-4 rounded-2xl border border-gray-200 bg-gray-50 px-4 py-4 text-sm text-gray-600">
                备注：{record.remark}
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </main>
  );
}
