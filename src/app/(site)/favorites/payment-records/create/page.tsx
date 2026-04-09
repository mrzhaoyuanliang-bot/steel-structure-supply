// src/app/(site)/favorites/payment-records/create/page.tsx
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
  formatSettlementDate,
  getPaymentMethodLabel,
  getPaymentRecordStatusLabel,
  getPaymentRecordStatusTone,
  getSettlementPaymentStatusLabel,
  getSettlementPaymentStatusTone,
} from "@/lib/settlement-order-format";
import type { PaymentMethod, PaymentRecordStatus } from "@/types/payment-record";
import type { SettlementOrderDetail } from "@/types/settlement-order";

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

export default function PaymentRecordCreatePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const settlementOrderId = Number(searchParams.get("settlementOrderId") || 0);

  const [order, setOrder] = useState<SettlementOrderDetail | null>(null);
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
    if (!settlementOrderId) {
      setLoading(false);
      return;
    }

    const loadOrder = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/settlement-orders/${settlementOrderId}`, { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/favorites");
          return;
        }
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.order) {
          throw new Error(json?.msg || "结算单加载失败");
        }
        setOrder(json.order as SettlementOrderDetail);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "结算单加载失败");
      } finally {
        setLoading(false);
      }
    };

    void loadOrder();
  }, [router, settlementOrderId]);

  const amountNumber = Number(amount || 0);
  const summary = useMemo(() => {
    const paidAmount = Number(order?.paymentSummary.paidAmount || 0);
    const totalAmount = Number(order?.totalAmount || 0);
    const currentUnpaid = Number(order?.paymentSummary.unpaidAmount || 0);
    const nextUnpaid = round2(Math.max(0, totalAmount - paidAmount - Math.max(0, amountNumber)));
    return {
      totalAmount,
      paidAmount,
      currentUnpaid,
      nextUnpaid,
    };
  }, [amountNumber, order]);

  const handleSubmit = async () => {
    if (!order || saving) return;
    if (!paymentDate) {
      toast.error("请选择回款日期");
      return;
    }
    if (!Number.isFinite(amountNumber) || amountNumber <= 0) {
      toast.error("收款金额必须大于 0");
      return;
    }

    try {
      setSaving(true);
      const res = await fetch("/api/payment-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settlementOrderId: order.id,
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
        throw new Error(json?.msg || "回款单保存失败");
      }
      toast.success("回款单已保存");
      router.push(`/favorites/payment-records/${json.record.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "回款单保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-3xl font-extrabold text-gray-900">回款单</h1>
              <p className="mt-2 text-sm text-gray-500">基于结算单新增回款记录，并自动完成对账。</p>
            </div>
            <Button
              variant="outline"
              onClick={() =>
                router.push(
                  settlementOrderId
                    ? `/favorites/settlement-orders/${settlementOrderId}`
                    : "/favorites/receivables"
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

      <div className="gxt-container px-4 py-6 md:px-8">
        {loading ? (
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载结算单信息...
          </div>
        ) : !order ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center shadow-sm">
            <div className="text-lg font-bold text-gray-900">缺少有效结算单</div>
            <div className="mt-2 text-sm text-gray-500">
              请从结算单详情页进入，或在地址中携带 `settlementOrderId`。
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <DocumentFlowSection docType="settlement" docId={order.id} />

            <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-sm text-gray-500">回款单号</div>
                  <div className="mt-1 text-2xl font-extrabold tracking-tight text-gray-900">保存后自动生成</div>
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
                    <div className="text-[11px] tracking-wide text-gray-400">回款单号</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">保存后自动生成</div>
                  </div>
                  <div>
                    <div className="text-[11px] tracking-wide text-gray-400">状态</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">
                      {getPaymentRecordStatusLabel(status)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] tracking-wide text-gray-400">关联结算单号</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{order.settlementNo}</div>
                  </div>
                  <div>
                    <div className="text-[11px] tracking-wide text-gray-400">客户名称</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{order.customerName || "—"}</div>
                  </div>
                  <div>
                    <div className="text-[11px] tracking-wide text-gray-400">回款日期</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{paymentDate || "—"}</div>
                  </div>
                </div>
              </div>
            </section>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
              <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                <div className="text-base font-bold text-gray-900">回款录入区</div>
                <div className="mt-5 space-y-4">
                  <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
                    <div className="text-xs font-semibold tracking-wide text-gray-500">本次回款核心字段</div>
                    <div className="mt-3 grid gap-4 md:grid-cols-2">
                      <label className="block">
                        <div className="mb-1 text-xs text-gray-500">回款日期</div>
                        <input
                          type="date"
                          value={paymentDate}
                          onChange={(e) => setPaymentDate(e.target.value)}
                          className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                        />
                      </label>
                      <label className="block">
                        <div className="mb-1 text-xs text-gray-500">收款方式</div>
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
                        <div className="mb-1 text-xs text-gray-500">回款金额</div>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          placeholder="请输入本次收款金额"
                          className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                        />
                      </label>
                      <label className="block">
                        <div className="mb-1 text-xs text-gray-500">状态</div>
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
                    <div className="text-xs font-semibold tracking-wide text-gray-500">辅助信息</div>
                    <div className="mt-3 grid gap-4 md:grid-cols-2">
                      <label className="block">
                        <div className="mb-1 text-xs text-gray-500">收款账户名称</div>
                        <input
                          value={accountName}
                          onChange={(e) => setAccountName(e.target.value)}
                          placeholder="可选"
                          className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
                        />
                      </label>
                      <label className="block">
                        <div className="mb-1 text-xs text-gray-500">收款账号</div>
                        <input
                          value={accountNo}
                          onChange={(e) => setAccountNo(e.target.value)}
                          placeholder="可选"
                          className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
                        />
                      </label>
                      <label className="block md:col-span-2">
                        <div className="mb-1 text-xs text-gray-500">备注</div>
                        <textarea
                          value={remark}
                          onChange={(e) => setRemark(e.target.value)}
                          rows={4}
                          placeholder="填写回款说明"
                          className="w-full rounded-2xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-gray-900"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-gray-200 bg-gray-50/70 px-4 py-3">
                    <div className="grid gap-3 text-sm text-gray-600 md:grid-cols-3">
                      <div>
                        <span className="text-gray-400">合同编号：</span>
                        <span className="font-semibold text-gray-900">{order.contractNo || "—"}</span>
                      </div>
                      <div>
                        <span className="text-gray-400">当前回款状态：</span>
                        <span
                          className={`ml-1 inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold ${getSettlementPaymentStatusTone(
                            order.paymentSummary.paymentStatus
                          )}`}
                        >
                          {getSettlementPaymentStatusLabel(order.paymentSummary.paymentStatus)}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400">发货单号：</span>
                        <span className="font-semibold text-gray-900">{order.deliveryNo || "—"}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <aside className="space-y-5">
                <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                  <div className="text-base font-bold text-gray-900">回款摘要</div>
                  <div className="mt-4 rounded-2xl bg-gray-900 px-5 py-5 text-white">
                    <div className="grid gap-3 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-gray-300">应收总额</span>
                        <span className="font-semibold">{formatSettlementAmount(summary.totalAmount)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-gray-300">已回款</span>
                        <span className="font-semibold">{formatSettlementAmount(summary.paidAmount)}</span>
                      </div>
                    </div>
                    <div className="mt-4 grid gap-3">
                      <div className="rounded-2xl bg-white/8 px-4 py-3">
                        <div className="text-xs tracking-wide text-gray-300">本次回款金额</div>
                        <div className="mt-2 text-2xl font-black">
                          {formatSettlementAmount(Math.max(0, amountNumber || 0))}
                        </div>
                      </div>
                      <div className="rounded-2xl bg-white/8 px-4 py-3">
                        <div className="text-xs tracking-wide text-gray-300">回款后未回款</div>
                        <div className="mt-2 text-2xl font-black">{formatSettlementAmount(summary.nextUnpaid)}</div>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 space-y-3 text-sm text-gray-700">
                    <div className="flex items-center justify-between gap-3">
                      <span>当前回款状态</span>
                      <span
                        className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${getSettlementPaymentStatusTone(
                          order.paymentSummary.paymentStatus
                        )}`}
                      >
                        {getSettlementPaymentStatusLabel(order.paymentSummary.paymentStatus)}
                      </span>
                    </div>
                  </div>
                  {summary.paidAmount + Math.max(0, amountNumber) > summary.totalAmount ? (
                    <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                      本次保存后将出现超额回款，系统会允许保存并在结算单中标记预警。
                    </div>
                  ) : null}
                </section>

                <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
                  <div className="text-base font-bold text-gray-900">关联结算信息</div>
                  <div className="mt-4 space-y-3 text-sm text-gray-700">
                    <div>结算日期：{formatSettlementDate(order.settlementDate || order.createdAt)}</div>
                    <div>发货单号：{order.deliveryNo || "—"}</div>
                    <div>当前未回款：{formatSettlementAmount(order.paymentSummary.unpaidAmount)}</div>
                  </div>
                  <Link
                    href={`/favorites/settlement-orders/${order.id}`}
                    className="mt-4 inline-flex text-sm font-semibold text-gray-900 underline-offset-4 hover:underline"
                  >
                    查看结算单详情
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
                保存回款单
              </Button>
              <Button
                variant="outline"
                onClick={() => router.push(`/favorites/receivables?settlementOrderId=${order.id}`)}
                className="h-10 rounded-full px-5 text-sm font-semibold"
              >
                查看回款记录
              </Button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
