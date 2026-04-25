// src/app/(site)/favorites/contracts/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import {
  ChevronLeft,
  FileText,
  Loader2,
  LockKeyhole,
  MoreHorizontal,
  ReceiptText,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import ContractEditor from "@/components/favorites/ContractEditor";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import { getContractCloseTypeLabel } from "@/lib/contract-format";
import {
  formatSettlementAmount,
  getContractPaymentStatusLabel,
  getContractPaymentStatusTone,
} from "@/lib/settlement-order-format";
import type { ContractCloseType, ContractDetail } from "@/types/contract";

function formatAmount(value: number | null | undefined) {
  const num = Number(value || 0);
  return Number.isFinite(num) ? num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",") : "0.00";
}

function formatWeight(value: number | null | undefined) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(3).replace(/\.?0+$/, "") : "—";
}

export default function ContractDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<ContractDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [closePanelOpen, setClosePanelOpen] = useState(false);
  const [closeType, setCloseType] = useState<ContractCloseType>("NORMAL");
  const [closeRemark, setCloseRemark] = useState("");
  const [closing, setClosing] = useState(false);
  const [canceling, setCanceling] = useState(false);

  useEffect(() => {
    const loadOrder = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/contracts/${params.id}`, { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/favorites");
          return;
        }
        if (res.status === 403) {
          toast.error("当前账号未开通客户报价清单");
          router.replace("/favorites");
          return;
        }
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.order) {
          throw new Error(json?.msg || "加载失败");
        }
        setOrder(json.order as ContractDetail);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "加载失败");
      } finally {
        setLoading(false);
      }
    };

    void loadOrder();
  }, [params.id, router]);

  const handleCloseContract = async () => {
    if (!order || closing) return;
    try {
      setClosing(true);
      const res = await fetch(`/api/contracts/${order.id}?action=close-contract`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          closeType,
          remark: closeRemark.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "合同完结失败");
      }
      setOrder(json.order as ContractDetail);
      setClosePanelOpen(false);
      setCloseRemark("");
      toast.success("合同已完结");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "合同完结失败");
    } finally {
      setClosing(false);
    }
  };

  const handleReopenContract = async () => {
    if (!order || closing) return;
    if (!window.confirm("确认撤销合同完结吗？撤销后可重新执行完结判断。")) return;
    try {
      setClosing(true);
      const res = await fetch(`/api/contracts/${order.id}?action=reopen-contract`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "撤销完结失败");
      }
      setOrder(json.order as ContractDetail);
      toast.success("合同已撤销完结");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "撤销完结失败");
    } finally {
      setClosing(false);
    }
  };

  const handleCancelContract = async () => {
    if (!order || canceling) return;
    const blockingReason = order.cancelCheck.blockingReasons[0];
    if (!order.cancelCheck.canCancel) {
      toast.error(blockingReason || "当前合同暂不允许撤销");
      return;
    }
    if (!window.confirm(`确认撤销合同 ${order.contractNo} 吗？撤销后合同和明细将被删除。`)) return;

    try {
      setCanceling(true);
      const res = await fetch(`/api/contracts/${order.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "撤销合同失败");
      }
      toast.success("合同已撤销");
      router.push("/favorites/contracts");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "撤销合同失败");
    } finally {
      setCanceling(false);
    }
  };

  return (
    <main className="-mt-[68px] min-h-screen bg-gray-50 pt-[60px] pb-28 md:mt-0 md:pt-0 md:pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="fixed inset-x-0 top-0 z-[60] grid h-[60px] grid-cols-[40px_1fr_auto] items-center gap-2 border-b border-gray-200 bg-white px-4 md:hidden">
          <button
            type="button"
            onClick={() => router.push("/favorites/contracts")}
            className="flex h-9 w-9 items-center justify-center rounded-full text-gray-950 active:bg-gray-100"
            aria-label="返回合同列表"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className="min-w-0 truncate text-center text-xl font-bold tracking-tight text-gray-950">
            合同详情
          </h1>
          <div className="flex items-center gap-1.5">
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
              {order?.closure ? "已完结" : "未完结"}
            </span>
            <button
              type="button"
              className="flex h-8 w-8 items-center justify-center rounded-full text-gray-950 active:bg-gray-100"
              aria-label="更多"
            >
              <MoreHorizontal className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="hidden items-center justify-between gap-3 md:flex">
            <h1 className="text-3xl font-extrabold text-gray-900">合同详情</h1>
            <Button
              variant="outline"
              onClick={() => router.push("/favorites/contracts")}
              className="h-8 rounded-full px-3 text-xs font-semibold"
            >
              <ChevronLeft className="mr-1 h-3 w-3" />
              返回合同列表
            </Button>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        {loading ? (
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载合同...
          </div>
        ) : !order ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-4 py-16 text-center text-sm text-gray-400 shadow-sm">
            未找到该合同。
          </div>
        ) : (
          <div className="space-y-5">
            <DocumentFlowSection
              docType="contract"
              docId={order.id}
              refreshKey={`${order.closure?.closeType || "OPEN"}-${order.closure?.closedAt || ""}`}
            />
            <section className="rounded-[16px] border border-gray-200 bg-white p-4 shadow-sm md:rounded-3xl md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="text-base font-bold text-gray-900">合同收款</div>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${getContractPaymentStatusTone(
                        order.paymentSummary.paymentStatus
                      )}`}
                    >
                      {getContractPaymentStatusLabel(order.paymentSummary.paymentStatus)}
                    </span>
                  </div>
                  <div className="mt-1 text-sm text-gray-500">
                    定金计入累计已收金额，但不会提前点亮收款后续节点；后续仍按原结算链路开放。
                  </div>
                </div>
                <div className="hidden flex-wrap gap-2 md:flex">
                  <Button
                    onClick={() =>
                      router.push(`/favorites/payment-records/create?contractId=${order.id}`)
                    }
                    className="h-9 rounded-full px-4 text-sm font-semibold"
                  >
                    录入收款
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleCancelContract}
                    disabled={canceling || !order.cancelCheck.canCancel}
                    className="h-9 rounded-full border-red-200 px-4 text-sm font-semibold text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="mr-1.5 h-4 w-4" />
                    {canceling ? "处理中..." : "撤销合同"}
                  </Button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
                  <div className="text-xs text-gray-500">合同应收</div>
                  <div className="mt-2 text-base font-semibold text-gray-900">
                    {formatSettlementAmount(order.paymentSummary.receivableAmount)}
                  </div>
                </div>
                <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
                  <div className="text-xs text-gray-500">累计已收</div>
                  <div className="mt-2 text-base font-semibold text-gray-900">
                    {formatSettlementAmount(order.paymentSummary.paidAmount)}
                  </div>
                </div>
                <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
                  <div className="text-xs text-gray-500">未收金额</div>
                  <div className="mt-2 text-base font-semibold text-gray-900">
                    {formatSettlementAmount(order.paymentSummary.unpaidAmount)}
                  </div>
                </div>
                <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
                  <div className="text-xs text-gray-500">累计定金/预付款</div>
                  <div className="mt-2 text-base font-semibold text-gray-900">
                    {formatSettlementAmount(order.paymentSummary.postedDepositAmount)}
                  </div>
                </div>
              </div>

              {!order.cancelCheck.canCancel && order.cancelCheck.blockingReasons.length > 0 ? (
                <div className="mt-4 rounded-2xl border border-amber-100 bg-amber-50 px-4 py-4 text-sm text-amber-800">
                  合同暂不可撤销：{order.cancelCheck.blockingReasons.join("；")}
                </div>
              ) : (
                <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-4 text-sm text-emerald-800">
                  当前无后续业务动作，可直接撤销合同。
                </div>
              )}
            </section>
            <section className="rounded-[16px] border border-gray-200 bg-white p-4 shadow-sm md:rounded-3xl md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="text-base font-bold text-gray-900">合同完结</div>
                    <span
                      className={[
                        "rounded-full px-2.5 py-1 text-xs font-semibold",
                        order.closure
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-700",
                      ].join(" ")}
                    >
                      {order.closure
                        ? getContractCloseTypeLabel(order.closure.closeType)
                        : "未完结"}
                    </span>
                  </div>
                  <div className="mt-1 text-sm text-gray-500">
                    按合同总重量、累计发货/结算、销售回款和采购付款判断。超出重量容差时可走尾差/短结完结。
                  </div>
                </div>
                <div className="hidden flex-wrap gap-2 md:flex">
                  {order.closure ? (
                    <Button
                      variant="outline"
                      onClick={() => void handleReopenContract()}
                      disabled={closing}
                      className="h-9 rounded-full px-4 text-sm font-semibold"
                    >
                      <RotateCcw className="mr-1.5 h-4 w-4" />
                      撤销完结
                    </Button>
                  ) : (
                    <Button
                      onClick={() => setClosePanelOpen(true)}
                      disabled={closing}
                      className="h-9 rounded-full px-4 text-sm font-semibold"
                    >
                      <LockKeyhole className="mr-1.5 h-4 w-4" />
                      完结合同
                    </Button>
                  )}
                </div>
              </div>

              {order.closeCheck ? (
                <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
                    <div className="text-xs text-gray-500">合同 / 履约重量</div>
                    <div className="mt-2 text-base font-semibold text-gray-900">
                      {formatWeight(order.closeCheck.contractWeightTon)} /{" "}
                      {formatWeight(order.closeCheck.fulfilledWeightTon)} 吨
                    </div>
                    <div className="mt-1 text-xs text-gray-500">
                      差额 {formatWeight(order.closeCheck.diffWeightTon)} 吨，容差{" "}
                      {formatWeight(order.closeCheck.toleranceWeightTon)} 吨
                    </div>
                  </div>
                  <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
                    <div className="text-xs text-gray-500">发货 / 结算</div>
                    <div className="mt-2 text-base font-semibold text-gray-900">
                      {order.closeCheck.deliveryCount} 车 / {order.closeCheck.settlementCount} 单
                    </div>
                    <div className="mt-1 text-xs text-gray-500">
                      {order.closeCheck.allDeliveriesSettled ? "发货均已结算" : "仍有发货未结算"}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
                    <div className="text-xs text-gray-500">销售未收</div>
                    <div className="mt-2 text-base font-semibold text-gray-900">
                      {formatAmount(order.closeCheck.salesUnpaidAmount)} 元
                    </div>
                    <div className="mt-1 text-xs text-gray-500">
                      容差 {formatAmount(order.closeCheck.amountTolerance)} 元
                    </div>
                  </div>
                  <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
                    <div className="text-xs text-gray-500">采购未付</div>
                    <div className="mt-2 text-base font-semibold text-gray-900">
                      {formatAmount(order.closeCheck.purchaseUnpaidAmount)} 元
                    </div>
                    <div className="mt-1 text-xs text-gray-500">
                      {order.closeCheck.purchaseSettled ? "采购侧已结清" : "采购侧未结清"}
                    </div>
                  </div>
                </div>
              ) : null}

              {order.closure ? (
                <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-4 text-sm text-emerald-800">
                  已按“{getContractCloseTypeLabel(order.closure.closeType)}”完结
                  {order.closure.remark ? `，说明：${order.closure.remark}` : ""}
                </div>
              ) : order.closeCheck && order.closeCheck.blockingReasons.length > 0 ? (
                <div className="mt-4 rounded-2xl border border-amber-100 bg-amber-50 px-4 py-4 text-sm text-amber-800">
                  当前阻断：{order.closeCheck.blockingReasons.join("；")}
                </div>
              ) : null}
            </section>

            {closePanelOpen ? (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6">
                <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xl font-extrabold text-gray-900">完结合同</div>
                      <div className="mt-1 text-sm text-gray-500">
                        正常完结需重量在容差内；超出容差但业务确认不再执行时，选择尾差/短结并填写原因。
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setClosePanelOpen(false)}
                      className="rounded-full p-2 text-gray-500 hover:bg-gray-100"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-5 grid gap-3 md:grid-cols-2">
                    <label className="block rounded-2xl border border-gray-200 bg-gray-50 px-4 py-4">
                      <div className="mb-1 text-xs text-gray-500">完结方式</div>
                      <select
                        value={closeType}
                        onChange={(e) => setCloseType(e.target.value as ContractCloseType)}
                        className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900"
                      >
                        <option value="NORMAL">正常完结</option>
                        <option value="TOLERANCE">尾差完结</option>
                        <option value="MANUAL_SHORT_CLOSE">手动短结</option>
                      </select>
                    </label>
                    <div className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-4 text-sm text-gray-600">
                      <div className="text-xs text-gray-500">系统判断</div>
                      <div className="mt-2 font-semibold text-gray-900">
                        {order.closeCheck?.canNormalClose
                          ? "满足正常完结"
                          : order.closeCheck?.canManualClose
                            ? "可走尾差/短结"
                            : "暂不满足完结"}
                      </div>
                    </div>
                  </div>

                  <label className="mt-4 block rounded-2xl border border-gray-200 bg-gray-50 px-4 py-4">
                    <div className="mb-1 text-xs text-gray-500">完结说明</div>
                    <textarea
                      value={closeRemark}
                      onChange={(e) => setCloseRemark(e.target.value)}
                      placeholder="例如：剩余理论重量不再执行，客户确认按本批实际过磅完结"
                      className="min-h-24 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-gray-900"
                    />
                  </label>

                  <div className="mt-5 flex justify-end gap-2">
                    <Button
                      variant="outline"
                      onClick={() => setClosePanelOpen(false)}
                      className="h-9 rounded-full px-4 text-sm font-semibold"
                    >
                      取消
                    </Button>
                    <Button
                      onClick={() => void handleCloseContract()}
                      disabled={closing}
                      className="h-9 rounded-full px-4 text-sm font-semibold"
                    >
                      {closing ? "处理中..." : "确认完结"}
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}

            <ContractEditor initialOrder={order} onSaved={setOrder} />
          </div>
        )}
      </div>
      {order ? (
        <div className="fixed inset-x-0 bottom-0 z-40 rounded-t-[16px] border border-gray-200 bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] md:hidden">
          <div className="grid grid-cols-4 items-start gap-1">
            <button
              type="button"
              onClick={() =>
                router.push(`/favorites/payment-records/create?contractId=${order.id}`)
              }
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950"
            >
              <ReceiptText className="h-[22px] w-[22px]" />
              <span>收款</span>
            </button>
            {order.closure ? (
              <button
                type="button"
                onClick={() => void handleReopenContract()}
                disabled={closing}
                className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950 disabled:text-gray-400"
              >
                <RotateCcw className="h-[22px] w-[22px]" />
                <span>{closing ? "处理中" : "撤完结"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setClosePanelOpen(true)}
                disabled={closing}
                className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950 disabled:text-gray-400"
              >
                <LockKeyhole className="h-[22px] w-[22px]" />
                <span>完结</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => router.push("/favorites/contracts")}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950"
            >
              <FileText className="h-[22px] w-[22px]" />
              <span>合同列表</span>
            </button>
            <button
              type="button"
              onClick={handleCancelContract}
              disabled={canceling || !order.cancelCheck.canCancel}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-red-600 disabled:text-red-300"
            >
              <Trash2 className="h-[22px] w-[22px]" />
              <span>{canceling ? "处理中" : "撤销"}</span>
            </button>
          </div>
          <div className="mx-auto mt-3.5 h-1.5 w-32 rounded-full bg-black" />
        </div>
      ) : null}
    </main>
  );
}
