"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Loader2, Plus, Save, Trash2 } from "lucide-react";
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
        const res = await fetch(`/api/admin/purchase-orders/${params.id}`, { cache: "no-store" });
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

  const payable = useMemo(() => {
    if (!order) return null;
    const amount = resolvePayableAmount(order, items);
    const taxMode = resolveOrderTaxMode(order, items);
    const totalFees = fees.reduce((sum, fee) => sum + Number(fee.amount || 0), 0);
    const totalQuantity = items.reduce(
      (sum, item) => sum + Number((item.settlementQuantity ?? item.quantity) || 0),
      0
    );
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
      const res = await fetch(`/api/admin/purchase-orders/${order.id}`, {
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
      const res = await fetch(`/api/admin/purchase-orders/${order.id}`, {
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
      <main className="min-h-screen bg-gray-50 pb-16">
        <div className="gxt-container px-4 py-10 md:px-8">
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
      <main className="min-h-screen bg-gray-50 pb-16">
        <div className="gxt-container px-4 py-10 md:px-8">
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center text-sm text-gray-400 shadow-sm">
            未找到应付货款记录。
          </div>
        </div>
      </main>
    );
  }

  const taxMeta = getTaxModeMeta(payable.taxMode);
  const paymentMeta = getPurchasePaymentStatusMeta(payable.paymentStatus);

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container flex items-center justify-between px-4 py-6 md:px-8">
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

      <div className="gxt-container space-y-5 px-4 py-6 md:px-8">
        <DocumentFlowSection docType="payable" docId={order.id} />

        <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs uppercase tracking-[0.35em] text-gray-400">
                Accounts Payable
              </div>
              <div className="mt-2 text-3xl font-black tracking-tight text-gray-900">
                {order.purchaseNo || "—"}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-gray-500">
                <span>采购链下一步</span>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${taxMeta.badgeClassName}`}
                >
                  {taxMeta.label}
                </span>
                <span>来源进货单金额即当前应付货款</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Link
                href={`/favorites/purchase-payment-records/create?purchaseOrderId=${order.id}`}
                className="inline-flex h-10 items-center rounded-2xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                进入付款
              </Link>
              <div className="rounded-2xl border border-gray-200 bg-gray-50/80 px-4 py-3 text-right">
                <div className="text-[11px] font-medium tracking-[0.16em] text-gray-400">
                  更新时间
                </div>
                <div className="mt-1 text-sm font-semibold text-gray-700">
                  {formatDate(order.updatedAt)}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 grid gap-4 xl:grid-cols-4">
            <div className={`rounded-3xl border px-5 py-5 shadow-sm ${taxMeta.cardClassName}`}>
              <div className="text-xs font-semibold tracking-[0.18em] text-gray-500">货款应付</div>
              <div className="mt-3 text-3xl font-black tracking-tight text-gray-900">
                {formatAmount(payable.amount)}
                <span className="ml-1 text-lg font-bold text-gray-500">元</span>
              </div>
              <div className="mt-2 text-sm font-medium text-gray-600">{taxMeta.label} 口径</div>
            </div>
            <div className="rounded-3xl border border-slate-200 bg-slate-50 px-5 py-5 shadow-sm">
              <div className="text-xs font-semibold tracking-[0.18em] text-slate-500">费用合计</div>
              <div className="mt-3 text-3xl font-black tracking-tight text-slate-900">
                {formatAmount(payable.totalFees)}
                <span className="ml-1 text-lg font-bold text-slate-500">元</span>
              </div>
              <div className="mt-2 text-sm font-medium text-slate-600">
                运费 / 吊装费 / 拆包费等
              </div>
            </div>
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50 px-5 py-5 shadow-sm">
              <div className="text-xs font-semibold tracking-[0.18em] text-emerald-700">总应付</div>
              <div className="mt-3 text-3xl font-black tracking-tight text-gray-900">
                {formatAmount(payable.totalPayable)}
                <span className="ml-1 text-lg font-bold text-emerald-700">元</span>
              </div>
              <div className="mt-2 text-sm font-medium text-emerald-700">货款应付 + 费用合计</div>
            </div>
            <div className="rounded-3xl border border-rose-200 bg-rose-50 px-5 py-5 shadow-sm">
              <div className="text-xs font-semibold tracking-[0.18em] text-rose-700">剩余未付</div>
              <div className="mt-3 text-3xl font-black tracking-tight text-gray-900">
                {formatAmount(payable.unpaidAmount)}
                <span className="ml-1 text-lg font-bold text-rose-700">元</span>
              </div>
              <div className="mt-2 text-sm font-medium text-rose-700">
                已付 {formatAmount(payable.paidAmount)} 元 / 调整{" "}
                {formatAmount(payable.acceptedShortfallAmount)} 元
              </div>
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
              <div className="text-xs text-gray-500">供应商</div>
              <div className="mt-2 text-base font-semibold text-gray-900">
                {order.supplierNameSnapshot || "—"}
              </div>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
              <div className="text-xs text-gray-500">税务口径</div>
              <div className="mt-2 flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${taxMeta.badgeClassName}`}
                >
                  {taxMeta.shortLabel}
                </span>
                <span className="text-sm text-gray-600">{taxMeta.desc}</span>
              </div>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
              <div className="text-xs text-gray-500">结算数量</div>
              <div className="mt-2 text-base font-semibold text-gray-900">
                {formatQuantity(payable.totalQuantity)} {payable.unit}
              </div>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
              <div className="text-xs text-gray-500">费用合计</div>
              <div className="mt-2 text-base font-semibold text-gray-900">
                {formatAmount(payable.totalFees)} 元
              </div>
            </div>
            <div className="rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
              <div className="text-xs text-gray-500">付款状态</div>
              <div className="mt-2 flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${paymentMeta.badgeClassName}`}
                >
                  {paymentMeta.label}
                </span>
                <span className="text-sm text-gray-600">{paymentMeta.desc}</span>
              </div>
              <div className="mt-2 text-sm text-gray-500">
                付款进度 {formatAmount(payable.paymentProgress)}% · 待核未付{" "}
                {formatAmount(payable.pendingAmount)} 元
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-amber-100 bg-amber-50 px-4 py-4 text-sm text-amber-800">
            口径说明：应付货款直接取自进货单最后汇总金额；如果明细税务口径不一致，会显示为“混合口径”，便于后续付款前核对。
          </div>

          {payable.acceptedShortfallAmount > 0 ? (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-800">
              已登记结清调整 {formatAmount(payable.acceptedShortfallAmount)} 元
              {order.shortfallRemark ? `，说明：${order.shortfallRemark}` : ""}
            </div>
          ) : null}
        </section>

        <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="text-base font-bold text-gray-900">结清调整</div>
                <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                  已减免 {formatAmount(payable.acceptedShortfallAmount)} 元
                </span>
              </div>
              <div className="mt-1 text-sm text-gray-500">
                用于登记供应商同意减免、抹零、尾差核销。该金额不算实际付款，但会参与结清判断。
              </div>
            </div>
            <Button
              onClick={() => void handleSaveAdjustment()}
              disabled={savingAdjustment}
              className="h-9 rounded-full px-4 text-sm font-semibold"
            >
              <Save className="mr-1.5 h-4 w-4" />
              {savingAdjustment ? "保存中..." : "保存结清调整"}
            </Button>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-[200px_minmax(0,1fr)]">
            <label className="block rounded-2xl border border-gray-200 bg-gray-50 px-4 py-4">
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
            <label className="block rounded-2xl border border-gray-200 bg-gray-50 px-4 py-4">
              <div className="mb-1 text-xs text-gray-500">调整说明</div>
              <input
                value={adjustmentRemark}
                onChange={(e) => setAdjustmentRemark(e.target.value)}
                placeholder="例如：供应商同意尾差抹零 / 同意减免 200 元"
                className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900"
              />
            </label>
          </div>
        </section>

        <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-base font-bold text-gray-900">应付明细</div>
              <div className="mt-1 text-sm text-gray-500">
                每条应付行直接对应进货单明细，金额口径与进货单保持一致。
              </div>
            </div>
            <Link
              href={`/favorites/purchase-orders/${order.id}`}
              className="inline-flex h-10 items-center rounded-2xl border border-gray-200 px-4 text-sm font-semibold text-gray-700 transition hover:border-gray-300 hover:text-gray-900"
            >
              查看进货单
            </Link>
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-gray-200">
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100/90 text-left text-sm text-slate-700">
                    <th className="border-b border-slate-200 px-3 py-3 font-semibold">行号</th>
                    <th className="border-b border-slate-200 px-3 py-3 font-semibold">产品</th>
                    <th className="border-b border-slate-200 px-3 py-3 font-semibold">规格</th>
                    <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">
                      结算数量
                    </th>
                    <th className="border-b border-slate-200 px-3 py-3 text-center font-semibold">
                      税务口径
                    </th>
                    <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">
                      单价
                    </th>
                    <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">
                      应付金额
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => {
                    const itemTaxMeta = getTaxModeMeta(item.taxMode || order.taxMode || "incl_tax");
                    return (
                      <tr
                        key={`${item.id}-${index}`}
                        className="border-b border-slate-100 bg-white text-gray-700"
                      >
                        <td className="px-3 py-3 text-center font-semibold text-gray-900">
                          {index + 1}
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-semibold text-gray-900">
                            {item.productName || "—"}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-gray-600">{item.spec || "—"}</td>
                        <td className="px-3 py-3 text-right font-semibold text-gray-900">
                          {formatQuantity(item.settlementQuantity ?? item.quantity)}{" "}
                          {item.unit || payable.unit}
                        </td>
                        <td className="px-3 py-3 text-center">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${itemTaxMeta.badgeClassName}`}
                          >
                            {itemTaxMeta.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-semibold text-gray-900">
                          {item.unitPrice == null ? "—" : formatAmount(item.unitPrice)}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="text-lg font-black tracking-tight text-gray-900">
                            {formatAmount(item.amount)}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="text-base font-bold text-gray-900">费用区</div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  {fees.length} 笔
                </span>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                  合计 {formatAmount(payable.totalFees)} 元
                </span>
              </div>
              <div className="mt-1 text-sm text-gray-500">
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
            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3">
              <div className="grid items-end gap-2 md:grid-cols-[160px_140px_minmax(0,1fr)_120px]">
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
                    onChange={(e) => setDraftFee((prev) => ({ ...prev, remark: e.target.value }))}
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
            <div className="mt-4 rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-5 text-sm text-gray-500">
              暂无费用项。先在上方录入费用，再添加到下方列表。
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              <div className="text-xs font-semibold text-gray-500">费用列表</div>
              {fees.map((fee, index) => (
                <div
                  key={`${fee.id || "new"}-${index}`}
                  className="rounded-2xl border border-gray-200 bg-gray-50 px-3 py-3"
                >
                  <div className="grid items-end gap-2 md:grid-cols-[160px_140px_minmax(0,1fr)_52px]">
                    <label className="block">
                      <div className="mb-1 text-[11px] font-medium text-gray-500">费用类型</div>
                      <select
                        value={fee.feeType}
                        disabled={!isEditingFees}
                        onChange={(e) =>
                          updateFee(index, { feeType: e.target.value as PurchaseOrderFeeType })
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

                    <div className="flex items-end">
                      <Button
                        variant="outline"
                        onClick={() => removeFee(index)}
                        disabled={!isEditingFees}
                        className="h-10 w-full rounded-xl border-red-200 px-0 text-sm font-semibold text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
