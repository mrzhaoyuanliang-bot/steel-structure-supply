"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, Loader2 } from "lucide-react";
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
  getSettlementPaymentStatusLabel,
  getSettlementPaymentStatusTone,
} from "@/lib/settlement-order-format";
import type { PaymentRecordDetail } from "@/types/payment-record";

export default function PaymentRecordDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [record, setRecord] = useState<PaymentRecordDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/payment-records/${params.id}`, { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/favorites");
          return;
        }
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.record) {
          throw new Error(json?.msg || "回款信息加载失败");
        }
        setRecord(json.record as PaymentRecordDetail);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "回款信息加载失败");
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, [params.id, router]);

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="rounded-[28px] border border-gray-100 bg-gradient-to-b from-white to-gray-50/80 px-5 py-6 shadow-sm md:hidden">
            <div className="text-center">
              <h1 className="text-[30px] font-extrabold tracking-tight text-gray-900">回款单</h1>
              <p className="mt-2 text-sm text-gray-500">查看本次回款、结算状态和剩余未回款金额。</p>
            </div>
            <div className="mt-5 flex justify-center">
              <Button
                variant="outline"
                onClick={() =>
                  router.push(
                    record
                      ? `/favorites/receivables?settlementOrderId=${record.settlementOrderId}`
                      : "/favorites/receivables"
                  )
                }
                className="h-11 rounded-full px-5 text-base font-semibold shadow-sm"
              >
                <ChevronLeft className="mr-1.5 h-4 w-4" />
                返回回款列表
              </Button>
            </div>
          </div>

          <div className="hidden items-center justify-between gap-3 md:flex">
            <div>
              <h1 className="text-3xl font-extrabold text-gray-900">回款单</h1>
              <p className="mt-2 text-sm text-gray-500">查看本次回款信息，以及自动对账后的结算状态。</p>
            </div>
            <Button
              variant="outline"
              onClick={() =>
                router.push(
                  record
                    ? `/favorites/receivables?settlementOrderId=${record.settlementOrderId}`
                    : "/favorites/receivables"
                )
              }
              className="h-9 rounded-full px-4 text-sm font-semibold"
            >
              <ChevronLeft className="mr-1 h-4 w-4" />
              返回回款列表
            </Button>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        {loading ? (
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载回款信息...
          </div>
        ) : !record ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-4 py-16 text-center text-sm text-gray-400 shadow-sm">
            未找到该回款记录。
          </div>
        ) : (
          <div className="space-y-5">
            <DocumentFlowSection docType="payment" docId={record.id} />

            <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm text-gray-500">回款单号</div>
                  <div className="mt-1 text-xl font-black text-gray-900 md:text-2xl">{record.paymentNo}</div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${getPaymentRecordStatusTone(
                      record.status
                    )}`}
                  >
                    {getPaymentRecordStatusLabel(record.status)}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${getSettlementPaymentStatusTone(
                      record.settlementPaymentStatus
                    )}`}
                  >
                    {record.isShortfallAccepted
                      ? "结算单抹零完结"
                      : `结算单${getSettlementPaymentStatusLabel(record.settlementPaymentStatus)}`}
                  </span>
                </div>
              </div>
            </section>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
              <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                <div className="text-base font-bold text-gray-900">基础信息</div>
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-xs text-gray-500">回款单号</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{record.paymentNo}</div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-xs text-gray-500">关联结算单号</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{record.settlementNo || "—"}</div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-xs text-gray-500">合同编号</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{record.contractNo || "—"}</div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-xs text-gray-500">客户名称</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{record.customerName || "—"}</div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-xs text-gray-500">回款日期</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{formatSettlementDate(record.paymentDate)}</div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-xs text-gray-500">收款方式</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{getPaymentMethodLabel(record.paymentMethod)}</div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-xs text-gray-500">收款金额</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{formatSettlementAmount(record.amount)}</div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-xs text-gray-500">收款账户名称</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{record.accountName || "—"}</div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-xs text-gray-500">收款账号</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{record.accountNo || "—"}</div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3 md:col-span-2">
                    <div className="text-xs text-gray-500">备注</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{record.remark || "—"}</div>
                  </div>
                </div>
              </section>

              <aside className="space-y-5">
                <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                  <div className="text-base font-bold text-gray-900">回款摘要</div>
                  <div className="mt-4 space-y-3 text-sm text-gray-700">
                    <div className="flex items-center justify-between gap-3">
                      <span>结算应收总额</span>
                      <span className="font-semibold">{formatSettlementAmount(record.settlementTotalAmount)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span>累计已回款</span>
                      <span className="font-semibold">{formatSettlementAmount(record.settlementPaidAmount)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span>回款进度</span>
                      <span className="font-semibold">{record.settlementPaymentProgress.toFixed(2)}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-gray-100">
                      <div
                        className="h-2 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300"
                        style={{
                          width: `${Math.max(0, Math.min(100, record.settlementPaymentProgress))}%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span>本次回款金额</span>
                      <span className="font-semibold">{formatSettlementAmount(record.amount)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span>剩余未回款</span>
                      <span className="font-semibold">{formatSettlementAmount(record.settlementUnpaidAmount)}</span>
                    </div>
                  </div>
                  {record.isOverpaid ? (
                    <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                      已触发超额回款预警，超额金额 {formatSettlementAmount(record.overpaidAmount)}。
                    </div>
                  ) : null}
                  {record.isShortfallAccepted ? (
                    <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                      本单已按抹零完结，核销金额 {formatSettlementAmount(record.acceptedShortfallAmount)}。
                      {record.shortfallRemark ? ` ${record.shortfallRemark}` : ""}
                    </div>
                  ) : record.settlementPendingAmount > 0 ? (
                    <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                      仍有 {formatSettlementAmount(record.settlementPendingAmount)} 零头挂账，当前不会视为完结。
                    </div>
                  ) : null}
                </section>

                <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                  <div className="text-base font-bold text-gray-900">快捷入口</div>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-1">
                    <Button
                      onClick={() => router.push(`/favorites/payment-records/create?settlementOrderId=${record.settlementOrderId}`)}
                      className="h-11 rounded-2xl text-sm font-semibold md:h-10 md:rounded-full"
                    >
                      新增回款
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => router.push(`/favorites/settlement-orders/${record.settlementOrderId}`)}
                      className="h-11 rounded-2xl text-sm font-semibold md:h-10 md:rounded-full"
                    >
                      查看结算单
                    </Button>
                  </div>
                </section>
              </aside>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
