"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, FileText, Loader2, MoreHorizontal, Plus, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import { formatDateTimeInShanghai } from "@/lib/date";
import { getSettlementFeeTypeLabel } from "@/lib/settlement-order-format";
import type {
  PurchaseOrderDetail,
  PurchaseOrderFeeDetail,
  PurchaseOrderFeeInput,
  PurchaseOrderFeeType,
  PurchaseOrderItemDetail,
} from "@/types/purchase-order";

type PurchaseOrderResponse = {
  order: PurchaseOrderDetail;
  items: PurchaseOrderItemDetail[];
};

const FEE_TYPE_OPTIONS: PurchaseOrderFeeType[] = [
  "FREIGHT",
  "UNPACKING",
  "HOISTING",
  "WEIGHING",
  "PACKAGING",
  "OTHER",
];

function formatAmount(value: number | null | undefined) {
  const num = Number(value || 0);
  return Number.isFinite(num) ? num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",") : "0.00";
}

function formatQuantity(value: number | null | undefined) {
  const num = Number(value || 0);
  return Number.isFinite(num) ? num.toFixed(3).replace(/\.?0+$/, "") : "0";
}

function formatDate(value: string) {
  return formatDateTimeInShanghai(value);
}

function formatWeight(value: number | null | undefined) {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  return `${formatQuantity(Number(value))} 吨`;
}

function formatSourceQuantityInput(
  value: number | null | undefined,
  item: Pick<PurchaseOrderItemDetail, "unit">
) {
  if (value == null || !Number.isFinite(Number(value))) return "";
  return `${formatQuantity(Number(value))}${String(item.unit || "").trim()}`;
}

function getDisplaySourceQuantity(
  item: Pick<PurchaseOrderItemDetail, "quantity" | "unit" | "sourceQuantity" | "sourceUnit">
) {
  return {
    quantity: item.sourceQuantity ?? item.quantity,
    unit: item.sourceUnit || item.unit || null,
  };
}

function formatSpecRelation(item: {
  spec?: string | null;
  originalSpec?: string | null;
  currentSpec?: string | null;
}) {
  const purchaseSpec = String(item.spec || "").trim();
  const originalSpec = String(item.originalSpec || "").trim();
  const currentSpec = String(item.currentSpec || "").trim();
  const sourceSpec = originalSpec || purchaseSpec;
  return {
    purchaseSpec: purchaseSpec || "—",
    contractSpec: currentSpec || "—",
    isConverted: Boolean(currentSpec) && Boolean(sourceSpec) && currentSpec !== sourceSpec,
  };
}

function getPurchasePaymentStatusMeta(status: "UNPAID" | "PARTIAL" | "PAID") {
  switch (status) {
    case "PAID":
      return {
        label: "已付款",
        badgeClassName: "bg-emerald-100 text-emerald-700",
        desc: "当前应付已全部完成付款。",
      };
    case "PARTIAL":
      return {
        label: "部分付款",
        badgeClassName: "bg-amber-100 text-amber-700",
        desc: "当前应付已发生部分付款，仍有余额待付。",
      };
    case "UNPAID":
    default:
      return {
        label: "未付款",
        badgeClassName: "bg-rose-100 text-rose-700",
        desc: "当前应付尚未发生付款。",
      };
  }
}

function getTaxModeMeta(mode: string | null | undefined) {
  if (mode === "excl_tax") {
    return {
      label: "不含税",
      shortLabel: "未税",
      badgeClassName: "bg-slate-100 text-slate-700",
      cardClassName: "border-slate-200 bg-slate-50",
      desc: "当前应付货款按不含税口径记录。",
    };
  }
  if (mode === "mixed") {
    return {
      label: "混合口径",
      shortLabel: "混合",
      badgeClassName: "bg-amber-100 text-amber-700",
      cardClassName: "border-amber-200 bg-amber-50/70",
      desc: "当前进货明细同时存在含税与不含税金额，请按行核对。",
    };
  }
  return {
    label: "含税",
    shortLabel: "含税",
    badgeClassName: "bg-emerald-100 text-emerald-700",
    cardClassName: "border-emerald-200 bg-emerald-50/70",
    desc: "当前应付货款按含税口径记录。",
  };
}

function resolveOrderTaxMode(order: PurchaseOrderDetail, items: PurchaseOrderItemDetail[]) {
  const modes = Array.from(
    new Set(items.map((item) => String(item.taxMode || "").trim()).filter(Boolean))
  );
  if (modes.length > 1) return "mixed";
  if (modes.length === 1) return modes[0];
  return order.taxMode || "incl_tax";
}

function resolvePayableAmount(order: PurchaseOrderDetail, items: PurchaseOrderItemDetail[]) {
  if (typeof order.totalAmount === "number") return order.totalAmount;
  return items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
}

function createEmptyFeeDraft(): PurchaseOrderFeeInput {
  return {
    feeType: "FREIGHT",
    amount: null,
    remark: null,
    sortOrder: null,
  };
}

export default function PayableDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<PurchaseOrderDetail | null>(null);
  const [items, setItems] = useState<PurchaseOrderItemDetail[]>([]);
  const [relatedPayables, setRelatedPayables] = useState<PurchaseOrderDetail[]>([]);
  const [loadingRelatedPayables, setLoadingRelatedPayables] = useState(false);
  const [fees, setFees] = useState<PurchaseOrderFeeInput[]>([]);
  const [draftFee, setDraftFee] = useState<PurchaseOrderFeeInput>(createEmptyFeeDraft);
  const [isEditingFees, setIsEditingFees] = useState(false);
  const [adjustmentAmount, setAdjustmentAmount] = useState("");
  const [adjustmentRemark, setAdjustmentRemark] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingFees, setSavingFees] = useState(false);
  const [savingAdjustment, setSavingAdjustment] = useState(false);

  useEffect(() => {
    let alive = true;
    const run = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/purchase-orders/${params.id}`, { cache: "no-store" });
        const json = (await res.json().catch(() => ({}))) as Partial<PurchaseOrderResponse> & {
          ok?: boolean;
          msg?: string;
        };
        if (!res.ok || json?.ok === false || !json.order) {
          throw new Error(json?.msg || "应付货款加载失败");
        }
        if (!alive) return;
        setOrder(json.order);
        setItems(Array.isArray(json.items) ? json.items : []);
        setDraftFee(createEmptyFeeDraft());
        setIsEditingFees(false);
        setFees(
          Array.isArray(json.order.fees)
            ? json.order.fees.map((fee) => ({
                id: fee.id,
                feeType: fee.feeType,
                amount: fee.amount,
                remark: fee.remark,
                sortOrder: fee.sortOrder,
              }))
            : []
        );
        setAdjustmentAmount(
          json.order.acceptedShortfallAmount ? String(json.order.acceptedShortfallAmount) : ""
        );
        setAdjustmentRemark(json.order.shortfallRemark || "");
      } catch (error) {
        if (alive) {
          toast.error(error instanceof Error ? error.message : "应付货款加载失败");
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
    if (!order?.contractId) {
      setRelatedPayables([]);
      return;
    }

    let alive = true;
    const loadRelatedPayables = async () => {
      try {
        setLoadingRelatedPayables(true);
        const query = new URLSearchParams({ contractId: String(order.contractId) });
        const res = await fetch(`/api/purchase-orders?${query.toString()}`, {
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok || json?.ok === false || !Array.isArray(json?.items)) {
          throw new Error(json?.msg || "加载合同应付款列表失败");
        }
        setRelatedPayables(json.items as PurchaseOrderDetail[]);
      } catch (error) {
        if (!alive) return;
        setRelatedPayables([]);
        toast.error(error instanceof Error ? error.message : "加载合同应付款列表失败");
      } finally {
        if (alive) setLoadingRelatedPayables(false);
      }
    };

    void loadRelatedPayables();
    return () => {
      alive = false;
    };
  }, [order?.contractId]);

  const payable = useMemo(() => {
    if (!order) return null;
    const amount = resolvePayableAmount(order, items);
    const taxMode = resolveOrderTaxMode(order, items);
    const totalFees = fees.reduce((sum, fee) => sum + Number(fee.amount || 0), 0);
    const totalQuantity = items.reduce(
      (sum, item) => sum + Number((item.settlementQuantity ?? item.quantity) || 0),
      0
    );
    const summarizedWeight = items.reduce((sum, item) => sum + Number(item.weight || 0), 0);
    const totalWeight = summarizedWeight > 0 ? summarizedWeight : Number(order.realWeight || 0);
    return {
      amount,
      totalFees,
      totalPayable: amount + totalFees,
      paidAmount: Number(order.paidAmount || 0),
      effectivePaidAmount: Number(order.effectivePaidAmount || 0),
      pendingAmount: Number(
        order.pendingAmount ?? Math.max(0, amount + totalFees - Number(order.paidAmount || 0))
      ),
      unpaidAmount: Number(
        order.unpaidAmount ??
          Math.max(
            0,
            amount + totalFees - Number((order.effectivePaidAmount ?? order.paidAmount) || 0)
          )
      ),
      paymentProgress: Number(order.paymentProgress ?? 0),
      paymentStatus: order.paymentStatus || "UNPAID",
      acceptedShortfallAmount: Number(order.acceptedShortfallAmount ?? 0),
      taxMode,
      totalQuantity,
      totalWeight,
      unit: order.unit || items[0]?.unit || "吨",
    };
  }, [fees, items, order]);

  const addFee = () => {
    if (!isEditingFees) return;
    const amount = draftFee.amount == null ? null : Number(draftFee.amount);
    if (amount == null || !Number.isFinite(amount) || amount < 0) {
      toast.error("请输入有效的费用金额");
      return;
    }

    setFees((prev) => [
      ...prev,
      {
        feeType: draftFee.feeType,
        amount,
        remark: draftFee.remark || null,
        sortOrder: prev.length,
      },
    ]);
    setDraftFee(createEmptyFeeDraft());
  };

  const updateFee = (index: number, patch: Partial<PurchaseOrderFeeInput>) => {
    if (!isEditingFees) return;
    setFees((prev) =>
      prev.map((fee, feeIndex) => (feeIndex === index ? { ...fee, ...patch } : fee))
    );
  };

  const removeFee = (index: number) => {
    if (!isEditingFees) return;
    setFees((prev) => prev.filter((_, feeIndex) => feeIndex !== index));
  };

  const syncOrderFromResponse = (
    nextOrder: PurchaseOrderDetail,
    nextItems: PurchaseOrderItemDetail[]
  ) => {
    setOrder(nextOrder);
    setItems(nextItems);
    setDraftFee(createEmptyFeeDraft());
    setIsEditingFees(false);
    setFees(
      Array.isArray(nextOrder.fees)
        ? nextOrder.fees.map((fee: PurchaseOrderFeeDetail) => ({
            id: fee.id,
            feeType: fee.feeType,
            amount: fee.amount,
            remark: fee.remark,
            sortOrder: fee.sortOrder,
          }))
        : []
    );
    setAdjustmentAmount(
      nextOrder.acceptedShortfallAmount ? String(nextOrder.acceptedShortfallAmount) : ""
    );
    setAdjustmentRemark(nextOrder.shortfallRemark || "");
  };

  const handleSaveFees = async () => {
    if (!order || savingFees) return;
    try {
      setSavingFees(true);
      const res = await fetch(`/api/purchase-orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fees: fees.map((fee, index) => ({
            id: fee.id,
            feeType: fee.feeType,
            amount: fee.amount == null ? null : Number(fee.amount),
            remark: fee.remark || null,
            sortOrder: index,
          })),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as Partial<PurchaseOrderResponse> & {
        ok?: boolean;
        msg?: string;
      };
      if (!res.ok || json?.ok === false || !json.order) {
        throw new Error(json?.msg || "保存费用失败");
      }
      syncOrderFromResponse(json.order, Array.isArray(json.items) ? json.items : items);
      toast.success("费用已保存");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存费用失败");
    } finally {
      setSavingFees(false);
    }
  };

  const handleSaveAdjustment = async () => {
    if (!order || savingAdjustment) return;
    try {
      setSavingAdjustment(true);
      const numericAmount = adjustmentAmount.trim() === "" ? null : Number(adjustmentAmount);
      if (numericAmount != null && (!Number.isFinite(numericAmount) || numericAmount < 0)) {
        throw new Error("结清调整金额不能小于 0");
      }
      const res = await fetch(`/api/purchase-orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentAdjustment: {
            acceptedShortfallAmount: numericAmount,
            remark: adjustmentRemark.trim() || null,
          },
        }),
      });
      const json = (await res.json().catch(() => ({}))) as Partial<PurchaseOrderResponse> & {
        ok?: boolean;
        msg?: string;
      };
      if (!res.ok || json?.ok === false || !json.order) {
        throw new Error(json?.msg || "保存结清调整失败");
      }
      syncOrderFromResponse(json.order, Array.isArray(json.items) ? json.items : items);
      toast.success("结清调整已保存");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存结清调整失败");
    } finally {
      setSavingAdjustment(false);
    }
  };

  if (loading) {
    return (
      <main className="-mt-[68px] min-h-screen bg-gray-50 pt-[60px] pb-28 md:mt-0 md:pt-0 md:pb-16">
        <div className="fixed inset-x-0 top-0 z-[60] grid h-[60px] grid-cols-[40px_1fr_40px] items-center gap-2 border-b border-gray-200 bg-white px-4 md:hidden">
          <button
            type="button"
            onClick={() => router.back()}
            className="flex h-9 w-9 items-center justify-center rounded-full text-gray-950 active:bg-gray-100"
            aria-label="返回"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className="min-w-0 truncate text-center text-xl font-bold tracking-tight text-gray-950">
            应付货款详情
          </h1>
          <div />
        </div>
        <div className="gxt-container px-4 py-6 md:px-8 md:py-10">
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载应付货款...
          </div>
        </div>
      </main>
    );
  }

  if (!order || !payable) {
    return (
      <main className="-mt-[68px] min-h-screen bg-gray-50 pt-[60px] pb-28 md:mt-0 md:pt-0 md:pb-16">
        <div className="fixed inset-x-0 top-0 z-[60] grid h-[60px] grid-cols-[40px_1fr_40px] items-center gap-2 border-b border-gray-200 bg-white px-4 md:hidden">
          <button
            type="button"
            onClick={() => router.back()}
            className="flex h-9 w-9 items-center justify-center rounded-full text-gray-950 active:bg-gray-100"
            aria-label="返回"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className="min-w-0 truncate text-center text-xl font-bold tracking-tight text-gray-950">
            应付货款详情
          </h1>
          <div />
        </div>
        <div className="gxt-container px-4 py-6 md:px-8 md:py-10">
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center text-sm text-gray-400 shadow-sm">
            未找到应付货款记录。
          </div>
        </div>
      </main>
    );
  }

  const taxMeta = getTaxModeMeta(payable.taxMode);
  const paymentMeta = getPurchasePaymentStatusMeta(payable.paymentStatus);
  const isPayablePaid = payable.paymentStatus === "PAID" || payable.unpaidAmount <= 0;
  const paymentRecordsHref = `/favorites/purchase-payment-records?purchaseOrderId=${order.id}`;
  const otherRelatedPayables = relatedPayables.filter((item) => item.id !== order.id);
  const shouldShowRelatedPayables =
    Boolean(order.contractId) && (loadingRelatedPayables || otherRelatedPayables.length > 0);
  return (
    <>
      <style jsx global>{`
        @media (max-width: 767px) {
          footer {
            display: none !important;
          }
        }
      `}</style>
      <main className="-mt-[68px] min-h-screen bg-gray-50 pt-[60px] pb-28 md:mt-0 md:pt-0 md:pb-16">
        <div className="border-b border-gray-200 bg-white no-print">
          <div className="fixed inset-x-0 top-0 z-[60] grid h-[60px] grid-cols-[40px_1fr_auto] items-center gap-2 border-b border-gray-200 bg-white px-4 md:hidden">
            <button
              type="button"
              onClick={() => router.back()}
              className="flex h-9 w-9 items-center justify-center rounded-full text-gray-950 active:bg-gray-100"
              aria-label="返回"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <h1 className="min-w-0 truncate text-center text-xl font-bold tracking-tight text-gray-950">
              应付货款详情
            </h1>
            <div className="flex items-center gap-1.5">
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${paymentMeta.badgeClassName}`}
              >
                {paymentMeta.label}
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
          <div className="gxt-container hidden items-center justify-between px-4 py-6 md:flex md:px-8">
            <h1 className="text-3xl font-extrabold text-gray-900">应付货款</h1>
            <Button
              variant="outline"
              onClick={() => router.back()}
              className="h-8 rounded-full px-3 text-xs font-semibold"
            >
              <ChevronLeft className="mr-1 h-3 w-3" />
              返回
            </Button>
          </div>
        </div>

        <div className="gxt-container space-y-4 px-4 py-5 md:space-y-5 md:px-8 md:py-6">
          <DocumentFlowSection docType="payable" docId={order.id} />

          {shouldShowRelatedPayables ? (
            <section className="rounded-[16px] border border-gray-200 bg-white p-4 shadow-sm md:rounded-3xl md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-base font-semibold text-gray-900">同合同其他应付款</div>
                  <div className="mt-1 text-xs leading-5 text-gray-500 md:text-sm">
                    显示合同 {order.contractNoSnapshot || "—"} 下除当前单据外的其他应付款。
                  </div>
                </div>
                <div className="text-sm font-semibold text-gray-400">
                  共 {otherRelatedPayables.length} 张
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {loadingRelatedPayables ? (
                  <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-sm text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    正在加载本合同应付款...
                  </div>
                ) : otherRelatedPayables.length > 0 ? (
                  otherRelatedPayables.map((item) => {
                    const itemPayableAmount = Number(item.totalAmount || 0);
                    const itemContent = (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-semibold text-gray-900 md:text-lg">
                              {item.purchaseNo || `CG${String(item.id).padStart(6, "0")}`}
                            </span>
                            <span className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-600">
                              查看详情
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600 md:text-sm">
                            <span>供应商：{item.supplierNameSnapshot || "—"}</span>
                            <span>创建时间：{formatDate(item.createdAt)}</span>
                            <span>货款应付：{formatAmount(itemPayableAmount)} 元</span>
                          </div>
                        </div>
                        <div className="text-sm font-medium text-gray-500">进入应付</div>
                      </div>
                    );

                    return (
                      <Link
                        key={item.id}
                        href={`/favorites/payables/${item.id}`}
                        className="block rounded-[14px] border border-gray-200 px-3.5 py-3.5 transition-colors hover:border-gray-300 hover:bg-gray-50 md:rounded-2xl md:px-4 md:py-4"
                      >
                        {itemContent}
                      </Link>
                    );
                  })
                ) : (
                  <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-400">
                    当前合同下暂无其他应付款。
                  </div>
                )}
              </div>
            </section>
          ) : null}

          <section className="rounded-[16px] border border-gray-200 bg-white p-4 shadow-sm md:rounded-3xl md:p-6">
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
              <div className="space-y-4">
                <section className="rounded-[16px] border border-gray-200 bg-white p-4 md:rounded-3xl md:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-base font-bold text-gray-900">基础信息</div>
                      <div className="mt-1 text-xs leading-5 text-gray-500">
                        采购单号、供应商、合同与来源装车信息。
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${paymentMeta.badgeClassName}`}
                    >
                      {paymentMeta.label}
                    </span>
                  </div>

                  <div className="mt-4 rounded-[14px] border border-gray-200 bg-gray-50/80 p-4 md:rounded-3xl md:p-5">
                    <div className="grid grid-cols-2 gap-x-5 gap-y-4 md:gap-4">
                      <div className="min-w-0">
                        <div className="text-[11px] tracking-wide text-gray-400">进货单号</div>
                        <div className="mt-1 truncate text-sm font-semibold leading-5 text-gray-950 md:text-gray-900">
                          {order.purchaseNo || "—"}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] tracking-wide text-gray-400">供应商</div>
                        <div className="mt-1 truncate text-sm font-semibold leading-5 text-gray-950 md:text-gray-900">
                          {order.supplierNameSnapshot || "—"}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] tracking-wide text-gray-400">合同编号</div>
                        <div className="mt-1 truncate text-sm font-semibold leading-5 text-gray-950 md:text-gray-900">
                          {order.contractNoSnapshot || "—"}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] tracking-wide text-gray-400">来源装车</div>
                        <div className="mt-1 truncate text-sm font-semibold leading-5 text-gray-950 md:text-gray-900">
                          {order.sourceLoadingOrderId
                            ? `LC${String(order.sourceLoadingOrderId).padStart(6, "0")}`
                            : "—"}
                        </div>
                      </div>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-x-5 gap-y-4 border-t border-gray-200 pt-4 md:gap-4">
                      <div className="min-w-0">
                        <div className="text-[11px] tracking-wide text-gray-400">税务口径</div>
                        <div className="mt-1 truncate text-sm font-semibold leading-5 text-gray-950 md:text-gray-900">
                          {taxMeta.label}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] tracking-wide text-gray-400">更新时间</div>
                        <div className="mt-1 truncate text-sm font-semibold leading-5 text-gray-950 md:text-gray-900">
                          {formatDate(order.updatedAt)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 rounded-[14px] border border-amber-100 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800 md:rounded-2xl md:py-4 md:text-sm">
                    口径说明：应付货款直接取自进货单最后汇总金额；如果明细税务口径不一致，会显示为“混合口径”，便于后续付款前核对。
                  </div>

                  {payable.acceptedShortfallAmount > 0 ? (
                    <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-800">
                      已登记结清调整 {formatAmount(payable.acceptedShortfallAmount)} 元
                      {order.shortfallRemark ? `，说明：${order.shortfallRemark}` : ""}
                    </div>
                  ) : null}
                </section>

                <section className="rounded-[16px] border border-gray-200 bg-white p-4 md:rounded-3xl md:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="text-base font-bold text-gray-900">费用区</div>
                        {payable.totalFees > 0 ? (
                          <>
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                              {fees.length} 笔
                            </span>
                            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                              合计 {formatAmount(payable.totalFees)} 元
                            </span>
                          </>
                        ) : null}
                      </div>
                      <div className="mt-1 text-xs leading-5 text-gray-500 md:text-sm">
                        支持给供货商补录运费、吊装费、拆包费等费用，费用会并入总应付。
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {isEditingFees ? (
                        <Button
                          onClick={() => void handleSaveFees()}
                          disabled={savingFees}
                          className="h-9 rounded-full px-4 text-sm font-semibold"
                        >
                          <Save className="mr-1.5 h-4 w-4" />
                          {savingFees ? "保存中..." : "保存费用"}
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          onClick={() => setIsEditingFees(true)}
                          className="h-9 rounded-full px-4 text-sm font-semibold"
                        >
                          编辑费用
                        </Button>
                      )}
                    </div>
                  </div>

                  {isEditingFees ? (
                    <div className="mt-4 rounded-[14px] border border-slate-200 bg-slate-50 px-3 py-3 md:rounded-2xl">
                      <div className="grid items-end gap-2">
                        <label className="block">
                          <div className="mb-1 text-[11px] font-medium text-gray-500">费用类型</div>
                          <select
                            value={draftFee.feeType}
                            onChange={(e) =>
                              setDraftFee((prev) => ({
                                ...prev,
                                feeType: e.target.value as PurchaseOrderFeeType,
                              }))
                            }
                            className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900"
                          >
                            {FEE_TYPE_OPTIONS.map((type) => (
                              <option key={type} value={type}>
                                {getSettlementFeeTypeLabel(type)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <div className="mb-1 text-[11px] font-medium text-gray-500">金额</div>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={draftFee.amount ?? ""}
                            onChange={(e) =>
                              setDraftFee((prev) => ({
                                ...prev,
                                amount: e.target.value === "" ? null : Number(e.target.value),
                              }))
                            }
                            className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900"
                          />
                        </label>
                        <label className="block">
                          <div className="mb-1 text-[11px] font-medium text-gray-500">备注</div>
                          <input
                            value={draftFee.remark || ""}
                            onChange={(e) =>
                              setDraftFee((prev) => ({ ...prev, remark: e.target.value }))
                            }
                            placeholder="填写费用备注"
                            className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900"
                          />
                        </label>
                        <Button
                          variant="outline"
                          onClick={addFee}
                          className="h-10 rounded-xl px-4 text-sm font-semibold"
                        >
                          <Plus className="mr-1.5 h-4 w-4" />
                          添加到列表
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {fees.length === 0 ? (
                    <div className="mt-4 rounded-[14px] border border-dashed border-gray-200 bg-gray-50 px-4 py-5 text-sm text-gray-500 md:rounded-2xl">
                      暂无费用项。先在上方录入费用，再添加到下方列表。
                    </div>
                  ) : (
                    <div className="mt-4 space-y-2.5">
                      <div className="text-xs font-semibold text-gray-500">费用列表</div>
                      {fees.map((fee, index) => (
                        <div
                          key={`${fee.id || "new"}-${index}`}
                          className="rounded-[14px] border border-gray-200 bg-gray-50 px-3 py-3 md:rounded-2xl"
                        >
                          <div className="grid items-end gap-2">
                            <label className="block">
                              <div className="mb-1 text-[11px] font-medium text-gray-500">
                                费用类型
                              </div>
                              <select
                                value={fee.feeType}
                                disabled={!isEditingFees}
                                onChange={(e) =>
                                  updateFee(index, {
                                    feeType: e.target.value as PurchaseOrderFeeType,
                                  })
                                }
                                className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900 disabled:bg-gray-100"
                              >
                                {FEE_TYPE_OPTIONS.map((type) => (
                                  <option key={type} value={type}>
                                    {getSettlementFeeTypeLabel(type)}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="block">
                              <div className="mb-1 text-[11px] font-medium text-gray-500">金额</div>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={fee.amount ?? ""}
                                disabled={!isEditingFees}
                                onChange={(e) =>
                                  updateFee(index, {
                                    amount: e.target.value === "" ? null : Number(e.target.value),
                                  })
                                }
                                className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900 disabled:bg-gray-100"
                              />
                            </label>
                            <label className="block">
                              <div className="mb-1 text-[11px] font-medium text-gray-500">备注</div>
                              <input
                                value={fee.remark || ""}
                                disabled={!isEditingFees}
                                onChange={(e) => updateFee(index, { remark: e.target.value })}
                                placeholder="填写费用备注"
                                className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900 disabled:bg-gray-100"
                              />
                            </label>
                            <Button
                              variant="outline"
                              onClick={() => removeFee(index)}
                              disabled={!isEditingFees}
                              className="h-10 rounded-xl border-red-200 px-0 text-sm font-semibold text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="mr-1.5 h-4 w-4" />
                              删除费用
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              <section className="rounded-[16px] border border-gray-200 bg-white p-4 md:hidden">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-base font-bold text-slate-950">应付明细</div>
                    <div className="mt-1 text-xs leading-5 text-gray-500">
                      数量、规格、重量与金额直接复用进货单明细口径。
                    </div>
                  </div>
                  <Link
                    href={`/favorites/purchase-orders/${order.id}`}
                    className="inline-flex h-9 items-center rounded-full border border-gray-200 px-3 text-xs font-semibold text-gray-700 transition hover:border-gray-300 hover:text-gray-900"
                  >
                    查看进货单
                  </Link>
                </div>

                <div className="mt-4 space-y-3">
                  {items.map((item, index) => {
                    const itemTaxMeta = getTaxModeMeta(item.taxMode || order.taxMode || "incl_tax");
                    const specRelation = formatSpecRelation(item);
                    const sourceDisplay = getDisplaySourceQuantity(item);
                    return (
                      <article
                        key={`${item.id}-${index}-mobile`}
                        className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
                      >
                        <div className="grid grid-cols-2 bg-slate-50">
                          <div className="min-w-0 px-4 py-3">
                            <div className="break-words text-sm font-bold leading-6 text-slate-900">
                              {index + 1}. {item.productName || "—"}
                            </div>
                          </div>
                          <div className="min-w-0 break-words px-4 py-3 text-left text-sm font-semibold leading-6 text-slate-500 [overflow-wrap:anywhere]">
                            <div>规格：{specRelation.purchaseSpec}</div>
                            {specRelation.isConverted ? (
                              <div className="mt-1 inline-flex max-w-full rounded-full bg-slate-100 px-2.5 py-1 text-[11px] leading-4 text-slate-500">
                                合同规格 {specRelation.contractSpec}
                              </div>
                            ) : null}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 border-t border-slate-100">
                          <div className="flex items-center justify-between gap-3 px-4 py-3">
                            <div className="shrink-0 text-[11px] text-slate-500">留货数量</div>
                            <div className="min-w-0 text-right text-sm font-semibold text-slate-500">
                              {sourceDisplay.quantity == null
                                ? "—"
                                : formatSourceQuantityInput(sourceDisplay.quantity, {
                                    unit: sourceDisplay.unit,
                                  })}
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-3 px-4 py-3">
                            <div className="shrink-0 text-[11px] text-slate-500">重量</div>
                            <div className="min-w-0 text-right text-sm font-semibold text-slate-950">
                              {formatWeight(item.weight)}
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-3 px-4 py-3">
                            <div className="shrink-0 text-[11px] text-slate-500">单价</div>
                            <div className="min-w-0 text-right text-sm font-semibold text-slate-950">
                              {item.unitPrice == null ? "—" : formatAmount(item.unitPrice)}
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-3 px-4 py-3">
                            <div className="shrink-0 text-[11px] text-slate-500">计税方式</div>
                            <div className="min-w-0 text-right text-sm font-semibold text-slate-700">
                              {itemTaxMeta.shortLabel}
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-3 px-4 py-3">
                            <div className="shrink-0 text-[11px] text-slate-500">金额</div>
                            <div className="min-w-0 text-right text-sm font-black tracking-tight text-slate-950">
                              {formatAmount(item.amount)}
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-3 px-4 py-3">
                            <div className="shrink-0 text-[11px] text-slate-500">备注</div>
                            <div className="min-w-0 break-words text-right text-sm font-semibold text-slate-700">
                              {item.remark || "—"}
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>

              <aside className="rounded-[16px] border border-gray-200 bg-white p-4 md:rounded-3xl md:p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-base font-bold text-gray-900">应付摘要</div>
                    <div className="mt-1 text-xs text-gray-500">
                      货款、费用与付款状态仅内部跟踪。
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${paymentMeta.badgeClassName}`}
                  >
                    {paymentMeta.label}
                  </span>
                </div>

                <div className="mt-4 rounded-[14px] bg-gray-900 p-4 text-white md:mt-5 md:rounded-3xl md:p-5">
                  <div className="text-xs tracking-[0.2em] text-gray-400">总应付</div>
                  <div className="mt-2 whitespace-nowrap text-lg font-bold tabular-nums md:text-xl md:font-extrabold">
                    {formatAmount(payable.totalPayable)} 元
                  </div>
                  <div className="mt-4 space-y-2 border-t border-white/15 pt-4 text-sm text-gray-200">
                    <div className="flex items-center justify-between gap-3">
                      <span className="shrink-0">货款应付</span>
                      <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                        {formatAmount(payable.amount)} 元
                      </span>
                    </div>
                    {payable.totalFees > 0 ? (
                      <div className="flex items-center justify-between gap-3">
                        <span className="shrink-0">费用合计</span>
                        <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                          {formatAmount(payable.totalFees)} 元
                        </span>
                      </div>
                    ) : null}
                    {payable.totalWeight > 0 ? (
                      <div className="flex items-center justify-between gap-3">
                        <span className="shrink-0">总重量</span>
                        <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                          {formatQuantity(payable.totalWeight)} 吨
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  <div className="flex items-center justify-between text-sm text-gray-700">
                    <span>累计已付</span>
                    <span className="font-semibold">{formatAmount(payable.paidAmount)} 元</span>
                  </div>
                  {isPayablePaid ? (
                    <div className="flex items-center justify-between rounded-2xl border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                      <span>结清状态</span>
                      <span className="font-semibold">已付清</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-sm text-gray-700">
                        <span>待核未付</span>
                        <span className="font-semibold">
                          {formatAmount(payable.pendingAmount)} 元
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-sm text-gray-700">
                        <span>剩余未付</span>
                        <span className="font-semibold">
                          {formatAmount(payable.unpaidAmount)} 元
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex items-center justify-between text-sm text-gray-700">
                    <span>付款进度</span>
                    <span className="font-semibold">{formatAmount(payable.paymentProgress)}%</span>
                  </div>
                  <div className="flex items-center justify-between text-sm text-gray-700">
                    <span>结清调整</span>
                    <span className="font-semibold">
                      {formatAmount(payable.acceptedShortfallAmount)} 元
                    </span>
                  </div>
                </div>
                <div className="mt-4 border-t border-gray-200 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="text-sm font-bold text-gray-900">结清调整</div>
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                          已减免 {formatAmount(payable.acceptedShortfallAmount)} 元
                        </span>
                      </div>
                      <div className="mt-1 text-xs leading-5 text-gray-500">
                        登记供应商同意减免、抹零或尾差核销。
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 space-y-3">
                    <div className="space-y-3 rounded-[14px] border border-gray-200 bg-gray-50 px-3.5 py-3.5 md:rounded-2xl">
                      <label className="block">
                        <div className="mb-1 text-xs text-gray-500">减免 / 抹零金额</div>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={adjustmentAmount}
                          onChange={(e) => setAdjustmentAmount(e.target.value)}
                          placeholder="如 0.12 或 200"
                          className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900"
                        />
                      </label>
                      <label className="block">
                        <div className="mb-1 text-xs text-gray-500">调整说明</div>
                        <input
                          value={adjustmentRemark}
                          onChange={(e) => setAdjustmentRemark(e.target.value)}
                          placeholder="例如：尾差抹零"
                          className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900"
                        />
                      </label>
                    </div>
                    <Button
                      onClick={() => void handleSaveAdjustment()}
                      disabled={savingAdjustment}
                      className="h-10 w-full rounded-full text-sm font-semibold"
                    >
                      <Save className="mr-1.5 h-4 w-4" />
                      {savingAdjustment ? "保存中..." : "保存结清调整"}
                    </Button>
                  </div>
                </div>
              </aside>
            </div>
            <div className="no-print mt-6 hidden border-t border-gray-200 pt-6 md:block">
              <div className="flex flex-wrap gap-3">
                <Link
                  href={
                    isPayablePaid
                      ? paymentRecordsHref
                      : `/favorites/purchase-payment-records/create?purchaseOrderId=${order.id}`
                  }
                  className={[
                    "inline-flex h-10 items-center rounded-full px-5 text-sm font-semibold transition",
                    isPayablePaid
                      ? "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      : "bg-gray-900 text-white hover:bg-black",
                  ].join(" ")}
                >
                  {isPayablePaid ? "查看付款单" : "进入付款"}
                </Link>
                <Link
                  href={`/favorites/purchase-orders/${order.id}`}
                  className="inline-flex h-10 items-center rounded-full border border-gray-200 px-5 text-sm font-semibold text-gray-700 transition hover:border-gray-300 hover:text-gray-900"
                >
                  <FileText className="mr-1.5 h-4 w-4" />
                  查看进货单
                </Link>
                <Button
                  variant="outline"
                  onClick={() => router.back()}
                  className="h-10 rounded-full px-5 text-sm font-semibold"
                >
                  <ChevronLeft className="mr-1.5 h-4 w-4" />
                  返回
                </Button>
              </div>
            </div>
          </section>

          <section className="hidden rounded-[16px] border border-gray-200 bg-white p-4 shadow-sm md:block md:rounded-3xl md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-base font-bold text-slate-950">应付明细</div>
                <div className="mt-1 text-xs leading-5 text-gray-500 md:text-sm">
                  数量、规格、重量与金额直接复用进货单明细口径。
                </div>
              </div>
              <Link
                href={`/favorites/purchase-orders/${order.id}`}
                className="inline-flex h-9 items-center rounded-full border border-gray-200 px-3 text-xs font-semibold text-gray-700 transition hover:border-gray-300 hover:text-gray-900 md:h-10 md:rounded-2xl md:px-4 md:text-sm"
              >
                查看进货单
              </Link>
            </div>

            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200">
              <div className="overflow-x-auto">
                <table className="min-w-full table-fixed border-collapse text-[13px]">
                  <colgroup>
                    <col className="w-[5%]" />
                    <col className="w-[14%]" />
                    <col className="w-[20%]" />
                    <col className="w-[10%]" />
                    <col className="w-[10%]" />
                    <col className="w-[9%]" />
                    <col className="w-[9%]" />
                    <col className="w-[13%]" />
                    <col className="w-[10%]" />
                  </colgroup>
                  <thead>
                    <tr className="bg-slate-100 text-left text-[13px] text-slate-700">
                      <th className="border-b border-slate-200 px-3 py-3 font-semibold">行号</th>
                      <th className="border-b border-slate-200 px-3 py-3 font-semibold">产品</th>
                      <th className="border-b border-slate-200 px-3 py-3 font-semibold">规格</th>
                      <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">
                        留货数量
                      </th>
                      <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">
                        重量
                      </th>
                      <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">
                        单价
                      </th>
                      <th className="border-b border-slate-200 px-3 py-3 text-center font-semibold">
                        计税方式
                      </th>
                      <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">
                        金额
                      </th>
                      <th className="border-b border-slate-200 px-3 py-3 font-semibold">备注</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, index) => {
                      const itemTaxMeta = getTaxModeMeta(
                        item.taxMode || order.taxMode || "incl_tax"
                      );
                      const specRelation = formatSpecRelation(item);
                      const sourceDisplay = getDisplaySourceQuantity(item);
                      return (
                        <tr
                          key={`${item.id}-${index}`}
                          className="border-b border-slate-100 bg-white text-slate-700 transition-colors hover:bg-slate-50/80"
                        >
                          <td className="border-b border-slate-100 px-3 py-3 text-center align-top font-semibold text-slate-900">
                            {index + 1}
                          </td>
                          <td className="border-b border-slate-100 px-3 py-3 align-top">
                            <div className="break-words font-semibold leading-5 text-slate-950">
                              {item.productName || "—"}
                            </div>
                          </td>
                          <td className="border-b border-slate-100 px-3 py-3 align-top">
                            <div className="space-y-1.5">
                              <div className="break-words font-semibold leading-5 text-slate-900">
                                {specRelation.purchaseSpec}
                              </div>
                              {specRelation.isConverted ? (
                                <div className="inline-flex max-w-full rounded-full bg-slate-100 px-2.5 py-1 text-[12px] leading-4 text-slate-500">
                                  合同规格 {specRelation.contractSpec}
                                </div>
                              ) : null}
                            </div>
                          </td>
                          <td className="border-b border-slate-100 px-3 py-3 text-right align-top font-medium text-slate-500">
                            {sourceDisplay.quantity == null
                              ? "—"
                              : formatSourceQuantityInput(sourceDisplay.quantity, {
                                  unit: sourceDisplay.unit,
                                })}
                          </td>
                          <td className="border-b border-slate-100 px-3 py-3 text-right align-top font-semibold text-slate-900">
                            {formatWeight(item.weight)}
                          </td>
                          <td className="border-b border-slate-100 px-3 py-3 text-right align-top font-semibold text-slate-900">
                            {item.unitPrice == null ? "—" : formatAmount(item.unitPrice)}
                          </td>
                          <td className="border-b border-slate-100 px-3 py-3 text-center align-top text-slate-700">
                            {itemTaxMeta.shortLabel}
                          </td>
                          <td className="border-b border-slate-100 px-3 py-3 text-right align-top">
                            <div className="whitespace-nowrap font-black tracking-tight text-slate-950">
                              {formatAmount(item.amount)}
                            </div>
                          </td>
                          <td className="border-b border-slate-100 px-3 py-3 align-top text-slate-600">
                            {item.remark || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
        <div className="fixed inset-x-0 bottom-0 z-40 rounded-t-[16px] border border-gray-200 bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] md:hidden">
          <div className="grid grid-cols-3 items-start gap-3">
            <button
              type="button"
              onClick={() => router.back()}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950"
            >
              <ChevronLeft className="h-[22px] w-[22px]" />
              <span>返回</span>
            </button>
            <button
              type="button"
              onClick={() => router.push(`/favorites/purchase-orders/${order.id}`)}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950"
            >
              <FileText className="h-[22px] w-[22px]" />
              <span>进货单</span>
            </button>
            <button
              type="button"
              onClick={() =>
                router.push(
                  isPayablePaid
                    ? paymentRecordsHref
                    : `/favorites/purchase-payment-records/create?purchaseOrderId=${order.id}`
                )
              }
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-emerald-700"
            >
              {isPayablePaid ? (
                <FileText className="h-[22px] w-[22px]" />
              ) : (
                <Plus className="h-[22px] w-[22px]" />
              )}
              <span>{isPayablePaid ? "付款单" : "付款"}</span>
            </button>
          </div>
          <div className="mx-auto mt-3.5 h-1.5 w-32 rounded-full bg-black" />
        </div>
      </main>
    </>
  );
}
