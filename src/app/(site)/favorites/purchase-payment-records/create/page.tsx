"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-hot-toast";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import { formatDateInShanghai } from "@/lib/date";
import {
  formatSettlementAmount,
  getPaymentMethodLabel,
  getPaymentRecordStatusLabel,
  getPaymentRecordStatusTone,
  getSettlementPaymentStatusTone,
} from "@/lib/settlement-order-format";
import type { PaymentMethod, PaymentRecordStatus } from "@/types/payment-record";
import type { PurchaseOrderDetail } from "@/types/purchase-order";

const PAYMENT_METHOD_OPTIONS: PaymentMethod[] = [
  "BANK_TRANSFER",
  "WECHAT",
  "ALIPAY",
  "CASH",
  "OTHER",
];

const PAYMENT_STATUS_OPTIONS: PaymentRecordStatus[] = ["POSTED", "DRAFT"];

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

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

export default function PurchasePaymentRecordCreatePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const purchaseOrderId = Number(searchParams.get("purchaseOrderId") || 0);

  const [order, setOrder] = useState<PurchaseOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [paymentDate, setPaymentDate] = useState(formatDateInShanghai(new Date()));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("BANK_TRANSFER");
  const [amount, setAmount] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountNo, setAccountNo] = useState("");
  const [remark, setRemark] = useState("");
  const [status, setStatus] = useState<PaymentRecordStatus>("POSTED");

  useEffect(() => {
    if (!purchaseOrderId) {
      setLoading(false);
      return;
    }

    const loadOrder = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/admin/purchase-orders/${purchaseOrderId}`, {
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.order) {
          throw new Error(json?.msg || "进货单加载失败");
        }
        setOrder(json.order as PurchaseOrderDetail);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "进货单加载失败");
      } finally {
        setLoading(false);
      }
    };

    void loadOrder();
  }, [purchaseOrderId]);

  const amountNumber = Number(amount || 0);
  const summary = useMemo(() => {
    const cargoAmount = Number(order?.totalAmount || 0);
    const feeAmount = Number(
      order?.fees?.reduce((sum, fee) => sum + Number(fee.amount || 0), 0) || 0
    );
    const totalAmount = round2(cargoAmount + feeAmount);
    const currentPaidAmount = Number(order?.paidAmount || 0);
    const acceptedShortfallAmount = Number(order?.acceptedShortfallAmount || 0);
    const nextPaidAmount = round2(currentPaidAmount + Math.max(0, amountNumber));
    const effectivePaidAmount = round2(nextPaidAmount + acceptedShortfallAmount);
    const nextPending = round2(Math.max(0, totalAmount - nextPaidAmount));
    const nextUnpaid = round2(Math.max(0, totalAmount - effectivePaidAmount));
    const paymentStatus: "UNPAID" | "PARTIAL" | "PAID" =
      effectivePaidAmount <= 0 ? "UNPAID" : effectivePaidAmount < totalAmount ? "PARTIAL" : "PAID";
    return {
      cargoAmount,
      feeAmount,
      totalAmount,
      currentPaidAmount,
      acceptedShortfallAmount,
      nextPaidAmount,
      nextPending,
      nextUnpaid,
      paymentStatus,
    };
  }, [amountNumber, order]);

  const handleSubmit = async () => {
    if (!order || saving) return;
    if (!paymentDate) {
      toast.error("请选择付款日期");
      return;
    }
    if (!Number.isFinite(amountNumber) || amountNumber <= 0) {
      toast.error("付款金额必须大于 0");
      return;
    }

    try {
      setSaving(true);
      const res = await fetch("/api/purchase-payment-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purchaseOrderId: order.id,
          paymentDate,
          paymentMethod,
          amount: amountNumber,
          accountName: accountName.trim() || null,
          accountNo: accountNo.trim() || null,
          remark: remark.trim() || null,
          status,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.record) {
        throw new Error(json?.msg || "付款单保存失败");
      }
      toast.success("付款单已保存");
      router.push(`/favorites/purchase-payment-records/${json.record.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "付款单保存失败");
    } finally {
      setSaving(false);
    }
  };

  const returnHref = purchaseOrderId
    ? `/favorites/purchase-orders/${purchaseOrderId}`
    : "/favorites";

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white no-print">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-3xl font-extrabold text-gray-900">付款单</h1>
            <Button
              variant="outline"
              onClick={() => router.push(returnHref)}
              className="h-9 rounded-full px-4 text-sm font-semibold"
            >
              <ChevronLeft className="mr-1 h-4 w-4" />
              返回进货单
            </Button>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        {loading ? (
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载应付信息...
          </div>
        ) : !order ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center shadow-sm">
            <div className="text-lg font-bold text-gray-900">缺少有效进货单</div>
            <div className="mt-2 text-sm text-gray-500">
              请从应付货款页面进入，或在地址中携带 `purchaseOrderId`。
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <DocumentFlowSection
              docType="payable"
              docId={order.id}
              previewTarget="purchasePayment"
            />

            <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-sm text-gray-500">付款单号</div>
                  <div className="mt-1 text-2xl font-extrabold tracking-tight text-gray-900">
                    保存后自动生成
                  </div>
                </div>
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${getPaymentRecordStatusTone(
                    status
                  )}`}
                >
                  {getPaymentRecordStatusLabel(status)}
                </span>
              </div>

              <div className="mt-5 rounded-3xl border border-gray-200 bg-gray-50/80 p-5">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
                  <div>
                    <div className="text-[11px] tracking-wide text-gray-400">关联进货单号</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">
                      {order.purchaseNo || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] tracking-wide text-gray-400">供应商</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">
                      {order.supplierNameSnapshot || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] tracking-wide text-gray-400">付款日期</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">
                      {paymentDate || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] tracking-wide text-gray-400">付款状态</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">
                      {getPaymentRecordStatusLabel(status)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] tracking-wide text-gray-400">应付总额</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">
                      {formatSettlementAmount(summary.totalAmount)}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
              <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                <div className="text-base font-bold text-gray-900">付款录入区</div>
                <div className="mt-5 space-y-4">
                  <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
                    <div className="text-xs font-semibold tracking-wide text-gray-500">
                      本次付款核心字段
                    </div>
                    <div className="mt-3 grid gap-4 md:grid-cols-2">
                      <label className="block">
                        <div className="mb-1 text-xs text-gray-500">付款日期</div>
                        <input
                          type="date"
                          value={paymentDate}
                          onChange={(e) => setPaymentDate(e.target.value)}
                          className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                        />
                      </label>
                      <label className="block">
                        <div className="mb-1 text-xs text-gray-500">付款方式</div>
                        <select
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                          className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                        >
                          {PAYMENT_METHOD_OPTIONS.map((option) => (
                            <option key={option} value={option}>
                              {getPaymentMethodLabel(option)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <div className="mb-1 text-xs text-gray-500">付款金额</div>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          placeholder="填写本次付款金额"
                          className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                        />
                      </label>
                      <label className="block">
                        <div className="mb-1 text-xs text-gray-500">单据状态</div>
                        <select
                          value={status}
                          onChange={(e) => setStatus(e.target.value as PaymentRecordStatus)}
                          className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                        >
                          {PAYMENT_STATUS_OPTIONS.map((option) => (
                            <option key={option} value={option}>
                              {getPaymentRecordStatusLabel(option)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-gray-200 bg-white p-4">
                    <div className="text-xs font-semibold tracking-wide text-gray-500">
                      辅助信息
                    </div>
                    <div className="mt-3 grid gap-4 md:grid-cols-2">
                      <label className="block">
                        <div className="mb-1 text-xs text-gray-500">付款账户名称</div>
                        <input
                          value={accountName}
                          onChange={(e) => setAccountName(e.target.value)}
                          placeholder="可选"
                          className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                        />
                      </label>
                      <label className="block">
                        <div className="mb-1 text-xs text-gray-500">付款账号</div>
                        <input
                          value={accountNo}
                          onChange={(e) => setAccountNo(e.target.value)}
                          placeholder="可选"
                          className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                        />
                      </label>
                      <label className="block md:col-span-2">
                        <div className="mb-1 text-xs text-gray-500">备注</div>
                        <textarea
                          value={remark}
                          onChange={(e) => setRemark(e.target.value)}
                          rows={4}
                          placeholder="填写付款说明"
                          className="w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm outline-none focus:border-gray-900"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-gray-200 bg-gray-50/70 px-4 py-3">
                    <div className="grid gap-3 text-sm text-gray-600 md:grid-cols-3">
                      <div>
                        <span className="text-gray-400">合同编号：</span>
                        <span className="font-semibold text-gray-900">
                          {order.contractNoSnapshot || "—"}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400">来源装车：</span>
                        <span className="font-semibold text-gray-900">
                          {order.sourceLoadingOrderId
                            ? `LC${String(order.sourceLoadingOrderId).padStart(6, "0")}`
                            : "—"}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400">当前应付状态：</span>
                        <span
                          className={`ml-1 inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold ${getSettlementPaymentStatusTone(
                            order.paymentStatus
                          )}`}
                        >
                          {getPurchasePaymentStatusLabel(order.paymentStatus)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <aside className="space-y-5">
                <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                  <div className="text-base font-bold text-gray-900">付款摘要</div>
                  <div className="mt-4 rounded-2xl bg-gray-900 px-5 py-5 text-white">
                    <div className="grid gap-3 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-gray-300">货款应付</span>
                        <span className="font-semibold">
                          {formatSettlementAmount(summary.cargoAmount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-gray-300">费用合计</span>
                        <span className="font-semibold">
                          {formatSettlementAmount(summary.feeAmount)}
                        </span>
                      </div>
                    </div>
                    <div className="mt-4 grid gap-3">
                      <div className="rounded-2xl bg-white/8 px-4 py-3">
                        <div className="text-xs tracking-wide text-gray-300">总应付</div>
                        <div className="mt-2 text-2xl font-black">
                          {formatSettlementAmount(summary.totalAmount)}
                        </div>
                      </div>
                      <div className="rounded-2xl bg-white/8 px-4 py-3">
                        <div className="text-xs tracking-wide text-gray-300">本次付款金额</div>
                        <div className="mt-2 text-2xl font-black">
                          {formatSettlementAmount(Math.max(0, amountNumber || 0))}
                        </div>
                      </div>
                      <div className="rounded-2xl bg-white/8 px-4 py-3">
                        <div className="text-xs tracking-wide text-gray-300">保存后剩余未付</div>
                        <div className="mt-2 text-2xl font-black">
                          {formatSettlementAmount(summary.nextUnpaid)}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 space-y-3 text-sm text-gray-700">
                    <div className="flex items-center justify-between gap-3">
                      <span>当前累计已付</span>
                      <span className="font-semibold">
                        {formatSettlementAmount(summary.currentPaidAmount)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span>结清调整</span>
                      <span className="font-semibold">
                        {formatSettlementAmount(summary.acceptedShortfallAmount)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span>保存后待核未付</span>
                      <span className="font-semibold">
                        {formatSettlementAmount(summary.nextPending)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span>付款状态</span>
                      <span
                        className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${getSettlementPaymentStatusTone(
                          summary.paymentStatus
                        )}`}
                      >
                        {getPurchasePaymentStatusLabel(summary.paymentStatus)}
                      </span>
                    </div>
                  </div>
                  {summary.currentPaidAmount + Math.max(0, amountNumber) > summary.totalAmount &&
                  summary.totalAmount > 0 ? (
                    <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                      本次保存后将出现超额付款，系统会允许保存并在应付汇总中标记预警。
                    </div>
                  ) : null}
                </section>

                <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                  <div className="text-base font-bold text-gray-900">关联进货信息</div>
                  <div className="mt-4 space-y-3 text-sm text-gray-700">
                    <div>进货日期：{formatDateInShanghai(order.createdAt)}</div>
                    <div>进货单号：{order.purchaseNo || "—"}</div>
                    <div>当前未付款：{formatSettlementAmount(order.unpaidAmount)}</div>
                  </div>
                  <Link
                    href={`/favorites/purchase-orders/${order.id}`}
                    className="mt-4 inline-flex text-sm font-semibold text-gray-900 underline-offset-4 hover:underline"
                  >
                    查看进货单详情
                  </Link>
                </section>
              </aside>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                onClick={handleSubmit}
                disabled={saving}
                className="h-10 rounded-full bg-gray-900 px-5 text-sm font-semibold text-white hover:bg-black"
              >
                {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                保存付款单
              </Button>
              <Button
                variant="outline"
                onClick={() => router.push(returnHref)}
                className="h-10 rounded-full px-5 text-sm font-semibold"
              >
                返回进货单
              </Button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
