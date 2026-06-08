"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  FileText,
  Loader2,
  MoreHorizontal,
  Plus,
  Save,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import { formatDateTimeInShanghai } from "@/lib/date";
import type {
  ContractProfitSummary,
  ProfitFeeDetail,
  ProfitFeeInput,
  ProfitFeeType,
} from "@/types/profit";

const FEE_TYPE_OPTIONS: ProfitFeeType[] = [
  "SHORT_HAUL",
  "PROCESSING",
  "PROCESSING_REBATE",
  "DELIVERY",
  "TAX",
  "INPUT_TAX_CREDIT",
  "OUTPUT_INVOICE_COST",
  "OTHER",
];

function formatAmount(value: number | null | undefined) {
  const num = Number(value || 0);
  return Number.isFinite(num) ? num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",") : "0.00";
}

function formatPercent(value: number | null | undefined) {
  const num = Number(value);
  return Number.isFinite(num) ? `${num.toFixed(2)}%` : "—";
}

function formatDate(value: string) {
  return formatDateTimeInShanghai(value);
}

function getProfitFeeTypeLabel(type: ProfitFeeType) {
  if (type === "SHORT_HAUL") return "倒短运费";
  if (type === "PROCESSING") return "加工费";
  if (type === "PROCESSING_REBATE") return "加工费返还";
  if (type === "DELIVERY") return "送货运费";
  if (type === "TAX") return "税务费用";
  if (type === "INPUT_TAX_CREDIT") return "进项票抵扣";
  if (type === "OUTPUT_INVOICE_COST") return "销项开票成本";
  return "其他费用";
}

function getProfitFeeRemarkPlaceholder(type: ProfitFeeType) {
  if (type === "INPUT_TAX_CREDIT") {
    return "如：采购含税 36953.10 × 0.085，进项票管理口径抵扣";
  }
  if (type === "OUTPUT_INVOICE_COST") {
    return "如：不含税采购 33633.00 × 0.09，销售开票补票成本";
  }
  return "填写费用备注";
}

function getProfitFeeSignedAmount(fee: ProfitFeeInput | ProfitFeeDetail) {
  const amount = Number(fee.amount || 0);
  return fee.feeType === "PROCESSING_REBATE" || fee.feeType === "INPUT_TAX_CREDIT"
    ? -amount
    : amount;
}

function getToneClassName(tone: ContractProfitSummary["result"]["tone"]) {
  if (tone === "profit") return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (tone === "loss") return "border-rose-200 bg-rose-50 text-rose-700";
  return "border-slate-200 bg-slate-50 text-slate-700";
}

function getModeLabel(value: string | null | undefined) {
  if (value === "INCLUDED" || value === "incl_tax") return "含税";
  if (value === "EXCLUDED" || value === "excl_tax") return "不含税";
  return "混合/未标记";
}

function getPaymentStatusClassName(label: string) {
  if (label === "已完成") return "bg-emerald-100 text-emerald-700";
  if (label === "进行中") return "bg-amber-100 text-amber-700";
  return "bg-slate-100 text-slate-600";
}

function mapFees(fees: ProfitFeeDetail[] | undefined) {
  return Array.isArray(fees)
    ? fees.map((fee) => ({
        id: fee.id,
        feeType: fee.feeType,
        amount: fee.amount,
        remark: fee.remark,
        sortOrder: fee.sortOrder,
      }))
    : [];
}

function createEmptyFeeDraft(): ProfitFeeInput {
  return {
    feeType: "SHORT_HAUL",
    amount: null,
    remark: null,
    sortOrder: null,
  };
}

export default function ProfitDetailPage() {
  const params = useParams<{ contractId: string }>();
  const router = useRouter();
  const [summary, setSummary] = useState<ContractProfitSummary | null>(null);
  const [fees, setFees] = useState<ProfitFeeInput[]>([]);
  const [draftFee, setDraftFee] = useState<ProfitFeeInput>(createEmptyFeeDraft);
  const [isEditingFees, setIsEditingFees] = useState(false);
  const [isFeeEditorOpen, setIsFeeEditorOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingFees, setSavingFees] = useState(false);

  useEffect(() => {
    let alive = true;
    const run = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/profits/${params.contractId}`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.summary) {
          throw new Error(json?.msg || "利润节点加载失败");
        }
        if (!alive) return;
        setSummary(json.summary as ContractProfitSummary);
        setFees(mapFees((json.summary as ContractProfitSummary).fees));
        setDraftFee(createEmptyFeeDraft());
        setIsEditingFees(false);
        setIsFeeEditorOpen(false);
      } catch (error) {
        if (alive) {
          toast.error(error instanceof Error ? error.message : "利润节点加载失败");
        }
      } finally {
        if (alive) setLoading(false);
      }
    };

    void run();
    return () => {
      alive = false;
    };
  }, [params.contractId]);

  const hero = useMemo(() => {
    if (!summary) return null;
    return {
      toneClassName: getToneClassName(summary.result.tone),
      icon:
        summary.result.tone === "loss" ? (
          <TrendingDown className="h-5 w-5" />
        ) : summary.result.tone === "profit" ? (
          <TrendingUp className="h-5 w-5" />
        ) : (
          <Wallet className="h-5 w-5" />
        ),
    };
  }, [summary]);

  const draftExpenseAmount = useMemo(
    () => fees.reduce((sum, fee) => sum + getProfitFeeSignedAmount(fee), 0),
    [fees]
  );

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

  const updateFee = (index: number, patch: Partial<ProfitFeeInput>) => {
    if (!isEditingFees) return;
    setFees((prev) =>
      prev.map((fee, feeIndex) => (feeIndex === index ? { ...fee, ...patch } : fee))
    );
  };

  const removeFee = (index: number) => {
    if (!isEditingFees) return;
    setFees((prev) => prev.filter((_, feeIndex) => feeIndex !== index));
  };

  const openFeeEditor = () => {
    setFees(mapFees(summary?.fees));
    setDraftFee(createEmptyFeeDraft());
    setIsEditingFees(true);
    setIsFeeEditorOpen(true);
  };

  const closeFeeEditor = () => {
    setFees(mapFees(summary?.fees));
    setDraftFee(createEmptyFeeDraft());
    setIsEditingFees(false);
    setIsFeeEditorOpen(false);
  };

  const handleSaveFees = async () => {
    if (!summary || savingFees) return;
    try {
      setSavingFees(true);
      const res = await fetch(`/api/profits/${summary.contractId}`, {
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
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.summary) {
        throw new Error(json?.msg || "保存利润费用失败");
      }
      const nextSummary = json.summary as ContractProfitSummary;
      setSummary(nextSummary);
      setFees(mapFees(nextSummary.fees));
      setDraftFee(createEmptyFeeDraft());
      setIsEditingFees(false);
      setIsFeeEditorOpen(false);
      toast.success("利润费用已保存");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存利润费用失败");
    } finally {
      setSavingFees(false);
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
            利润详情
          </h1>
          <div />
        </div>
        <div className="gxt-container px-4 py-6 md:px-8 md:py-10">
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载利润节点...
          </div>
        </div>
      </main>
    );
  }

  if (!summary || !hero) {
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
            利润详情
          </h1>
          <div />
        </div>
        <div className="gxt-container px-4 py-6 md:px-8 md:py-10">
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center text-sm text-gray-400 shadow-sm">
            未找到利润节点数据。
          </div>
        </div>
      </main>
    );
  }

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
        <div className="border-b border-gray-200 bg-white">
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
              利润详情
            </h1>
            <div className="flex items-center gap-1.5">
              <span
                className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${hero.toneClassName}`}
              >
                {summary.result.statusLabel}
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
            <h1 className="text-2xl font-extrabold text-gray-900">利润节点</h1>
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
          <DocumentFlowSection docType="profit" docId={summary.contractId} />

          <section className="rounded-[16px] border border-gray-200 bg-white p-4 shadow-sm md:rounded-3xl md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-[0.24em] text-gray-400 md:text-xs md:tracking-[0.35em]">
                  Profit Node
                </div>
                <div className="mt-1 truncate text-xl font-bold tracking-tight text-gray-950 md:mt-2 md:text-2xl md:font-extrabold md:text-gray-900">
                  {summary.contractNo}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs leading-5 text-gray-500 md:text-sm">
                  <span>客户 {summary.customerName || "—"}</span>
                  <span>采购方 {summary.buyerName || "—"}</span>
                  <span>更新时间 {formatDate(summary.updatedAt)}</span>
                </div>
              </div>
              <div
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold md:gap-2 md:rounded-2xl md:px-4 md:py-3 md:text-sm ${hero.toneClassName}`}
              >
                {hero.icon}
                <span>{summary.result.statusLabel}</span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
              <div className="rounded-[14px] border border-emerald-200 bg-emerald-50 px-3.5 py-4 shadow-sm md:rounded-3xl md:px-5 md:py-5">
                <div className="text-[11px] font-semibold tracking-[0.12em] text-emerald-700 md:text-xs md:tracking-[0.18em]">
                  净利润
                </div>
                <div className="mt-2 text-lg font-bold tracking-tight text-gray-950 md:mt-3 md:text-[26px] md:font-black md:text-gray-900">
                  {formatAmount(summary.result.netProfit)}
                  <span className="ml-1 text-xs font-bold text-emerald-700 md:text-base">元</span>
                </div>
                <div className="mt-1 text-xs font-medium text-emerald-700 md:mt-2 md:text-sm">
                  净利率 {formatPercent(summary.result.netProfitRate)}
                </div>
              </div>
              <div className="rounded-[14px] border border-sky-200 bg-sky-50 px-3.5 py-4 shadow-sm md:rounded-3xl md:px-5 md:py-5">
                <div className="text-[11px] font-semibold tracking-[0.12em] text-sky-700 md:text-xs md:tracking-[0.18em]">
                  账面利润
                </div>
                <div className="mt-2 text-lg font-bold tracking-tight text-gray-950 md:mt-3 md:text-[26px] md:font-black md:text-gray-900">
                  {formatAmount(summary.result.bookProfit)}
                  <span className="ml-1 text-xs font-bold text-sky-700 md:text-base">元</span>
                </div>
                <div className="mt-1 text-xs font-medium text-sky-700 md:mt-2 md:text-sm">
                  利润率 {formatPercent(summary.result.bookProfitRate)}
                </div>
              </div>
              <button
                type="button"
                onClick={openFeeEditor}
                className="rounded-[14px] border border-amber-200 bg-amber-50 px-3.5 py-4 text-left shadow-sm transition hover:border-amber-300 hover:bg-amber-100/70 md:rounded-3xl md:px-5 md:py-5"
              >
                <div className="text-[11px] font-semibold tracking-[0.12em] text-amber-700 md:text-xs md:tracking-[0.18em]">
                  利润费用
                </div>
                <div className="mt-2 text-lg font-bold tracking-tight text-gray-950 md:mt-3 md:text-[26px] md:font-black md:text-gray-900">
                  {formatAmount(summary.result.expenseAmount)}
                  <span className="ml-1 text-xs font-bold text-amber-700 md:text-base">元</span>
                </div>
                <div className="mt-1 text-xs font-medium text-amber-700 md:mt-2 md:text-sm">
                  {summary.profitFees.itemCount} 笔费用/返还项 · 点击编辑
                </div>
              </button>
              <div className="rounded-[14px] border border-slate-200 bg-slate-50 px-3.5 py-4 shadow-sm md:rounded-3xl md:px-5 md:py-5">
                <div className="text-[11px] font-semibold tracking-[0.12em] text-slate-600 md:text-xs md:tracking-[0.18em]">
                  现金净流入
                </div>
                <div className="mt-2 text-lg font-bold tracking-tight text-gray-950 md:mt-3 md:text-[26px] md:font-black md:text-gray-900">
                  {formatAmount(summary.result.cashNetAmount)}
                  <span className="ml-1 text-xs font-bold text-slate-600 md:text-base">元</span>
                </div>
                <div className="mt-1 text-xs font-medium text-slate-600 md:mt-2 md:text-sm">
                  结清差额 {formatAmount(summary.result.closingNetAmount)} / 待收待付差额{" "}
                  {formatAmount(summary.result.pendingNetAmount)}
                </div>
              </div>
            </div>
          </section>

          <section className="grid gap-5 xl:grid-cols-2">
            <div className="rounded-[16px] border border-sky-100 bg-white p-4 shadow-sm md:rounded-3xl md:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-base font-bold text-gray-900">销售侧汇总</div>
                  <div className="mt-1 text-xs text-gray-500 md:text-sm">
                    来自结算单与回款进度汇总。
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getPaymentStatusClassName(summary.sales.paymentStatusLabel)}`}
                >
                  {summary.sales.paymentStatusLabel}
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-[14px] border border-gray-100 bg-sky-50/60 px-3.5 py-3.5 md:rounded-2xl md:px-4 md:py-4">
                  <div className="text-xs text-gray-500">销售总额</div>
                  <div className="mt-2 text-lg font-bold text-gray-950 md:text-xl md:font-black md:text-gray-900">
                    {formatAmount(summary.sales.totalAmount)} 元
                  </div>
                  <div className="mt-1 text-sm text-gray-500">
                    货款 {formatAmount(summary.sales.cargoAmount)} / 费用{" "}
                    {formatAmount(summary.sales.totalFees)}
                  </div>
                </div>
                <div className="rounded-[14px] border border-gray-100 bg-sky-50/60 px-3.5 py-3.5 md:rounded-2xl md:px-4 md:py-4">
                  <div className="text-xs text-gray-500">已回款</div>
                  <div className="mt-2 text-lg font-bold text-gray-950 md:text-xl md:font-black md:text-gray-900">
                    {formatAmount(summary.sales.paidAmount)} 元
                  </div>
                  <div className="mt-1 text-sm text-gray-500">
                    减免 {formatAmount(summary.sales.acceptedShortfallAmount)} / 有效{" "}
                    {formatAmount(summary.sales.effectivePaidAmount)}
                  </div>
                </div>
                <div className="rounded-[14px] border border-gray-100 bg-white px-3.5 py-3.5 md:rounded-2xl md:px-4 md:py-4">
                  <div className="text-xs text-gray-500">未回款</div>
                  <div className="mt-2 text-base font-semibold text-gray-900">
                    {formatAmount(summary.sales.unpaidAmount)} 元
                  </div>
                </div>
                <div className="rounded-[14px] border border-gray-100 bg-white px-3.5 py-3.5 md:rounded-2xl md:px-4 md:py-4">
                  <div className="text-xs text-gray-500">结算单数</div>
                  <div className="mt-2 text-base font-semibold text-gray-900">
                    {summary.sales.orderCount} 笔
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-[16px] border border-emerald-100 bg-white p-4 shadow-sm md:rounded-3xl md:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-base font-bold text-gray-900">采购侧汇总</div>
                  <div className="mt-1 text-xs text-gray-500 md:text-sm">
                    来自应付货款与供应商付款进度汇总。
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getPaymentStatusClassName(summary.purchase.paymentStatusLabel)}`}
                >
                  {summary.purchase.paymentStatusLabel}
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-[14px] border border-gray-100 bg-emerald-50/60 px-3.5 py-3.5 md:rounded-2xl md:px-4 md:py-4">
                  <div className="text-xs text-gray-500">采购总额</div>
                  <div className="mt-2 text-lg font-bold text-gray-950 md:text-xl md:font-black md:text-gray-900">
                    {formatAmount(summary.purchase.totalAmount)} 元
                  </div>
                  <div className="mt-1 text-sm text-gray-500">
                    货款 {formatAmount(summary.purchase.cargoAmount)} / 费用{" "}
                    {formatAmount(summary.purchase.totalFees)}
                  </div>
                </div>
                <div className="rounded-[14px] border border-gray-100 bg-emerald-50/60 px-3.5 py-3.5 md:rounded-2xl md:px-4 md:py-4">
                  <div className="text-xs text-gray-500">已付款</div>
                  <div className="mt-2 text-lg font-bold text-gray-950 md:text-xl md:font-black md:text-gray-900">
                    {formatAmount(summary.purchase.paidAmount)} 元
                  </div>
                  <div className="mt-1 text-sm text-gray-500">
                    减免 {formatAmount(summary.purchase.acceptedShortfallAmount)} / 有效{" "}
                    {formatAmount(summary.purchase.effectivePaidAmount)}
                  </div>
                </div>
                <div className="rounded-[14px] border border-gray-100 bg-white px-3.5 py-3.5 md:rounded-2xl md:px-4 md:py-4">
                  <div className="text-xs text-gray-500">未付款</div>
                  <div className="mt-2 text-base font-semibold text-gray-900">
                    {formatAmount(summary.purchase.unpaidAmount)} 元
                  </div>
                </div>
                <div className="rounded-[14px] border border-gray-100 bg-white px-3.5 py-3.5 md:rounded-2xl md:px-4 md:py-4">
                  <div className="text-xs text-gray-500">应付单数</div>
                  <div className="mt-2 text-base font-semibold text-gray-900">
                    {summary.purchase.orderCount} 笔
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="grid gap-5 xl:grid-cols-2">
            <div className="rounded-[16px] border border-gray-200 bg-white p-4 shadow-sm md:rounded-3xl md:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-base font-bold text-gray-900">销售链单据</div>
                  <div className="mt-1 text-xs text-gray-500 md:text-sm">
                    每笔结算单参与利润测算。
                  </div>
                </div>
                <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
                  {summary.settlementOrders.length} 笔
                </span>
              </div>
              <div className="mt-4 space-y-3">
                {summary.settlementOrders.length === 0 ? (
                  <div className="rounded-[14px] border border-dashed border-gray-200 px-4 py-8 text-center text-sm text-gray-400 md:rounded-2xl md:py-10">
                    暂无结算单，利润节点仍处于待形成状态。
                  </div>
                ) : (
                  summary.settlementOrders.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      className="block rounded-[14px] border border-gray-200 bg-gray-50/70 px-3.5 py-3.5 transition hover:border-sky-200 hover:bg-sky-50/60 md:rounded-2xl md:px-4 md:py-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-base font-semibold text-gray-900">
                          {item.settlementNo}
                        </div>
                        <div className="text-sm font-semibold text-sky-700">
                          {formatAmount(item.totalAmount)} 元
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-500 md:text-sm">
                        <span>客户 {item.customerName || "—"}</span>
                        <span>{getModeLabel(item.priceMode)}</span>
                        <span>更新时间 {formatDate(item.updatedAt)}</span>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-gray-600 md:text-sm">
                        <div>货款 {formatAmount(item.cargoAmount)}</div>
                        <div>费用 {formatAmount(item.totalFees)}</div>
                        <div>未回 {formatAmount(item.unpaidAmount)}</div>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-[16px] border border-gray-200 bg-white p-4 shadow-sm md:rounded-3xl md:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-base font-bold text-gray-900">采购链单据</div>
                  <div className="mt-1 text-xs text-gray-500 md:text-sm">
                    每笔应付货款参与利润测算。
                  </div>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                  {summary.purchaseOrders.length} 笔
                </span>
              </div>
              <div className="mt-4 space-y-3">
                {summary.purchaseOrders.length === 0 ? (
                  <div className="rounded-[14px] border border-dashed border-gray-200 px-4 py-8 text-center text-sm text-gray-400 md:rounded-2xl md:py-10">
                    暂无应付货款，利润测算会等待采购侧数据齐备。
                  </div>
                ) : (
                  summary.purchaseOrders.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      className="block rounded-[14px] border border-gray-200 bg-gray-50/70 px-3.5 py-3.5 transition hover:border-emerald-200 hover:bg-emerald-50/60 md:rounded-2xl md:px-4 md:py-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-base font-semibold text-gray-900">
                          {item.purchaseNo || `应付 #${item.id}`}
                        </div>
                        <div className="text-sm font-semibold text-emerald-700">
                          {formatAmount(item.totalAmount)} 元
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-500 md:text-sm">
                        <span>供应商 {item.supplierName || "—"}</span>
                        <span>{getModeLabel(item.taxMode)}</span>
                        <span>更新时间 {formatDate(item.updatedAt)}</span>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-gray-600 md:text-sm">
                        <div>货款 {formatAmount(item.cargoAmount)}</div>
                        <div>费用 {formatAmount(item.totalFees)}</div>
                        <div>未付 {formatAmount(item.unpaidAmount)}</div>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>

        <div className="fixed inset-x-0 bottom-0 z-40 rounded-t-[16px] border border-gray-200 bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] md:hidden">
          <div className="grid grid-cols-2 items-start gap-3">
            <button
              type="button"
              onClick={() => router.push(`/favorites/contracts/${summary.contractId}`)}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950"
            >
              <FileText className="h-[22px] w-[22px]" />
              <span>合同详情</span>
            </button>
            <button
              type="button"
              onClick={openFeeEditor}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-amber-700"
            >
              <Plus className="h-[22px] w-[22px]" />
              <span>利润费用</span>
            </button>
          </div>
          <div className="mx-auto mt-3.5 h-1.5 w-32 rounded-full bg-black" />
        </div>

        {isFeeEditorOpen ? (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 md:items-center md:p-4">
            <div className="flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-[18px] border border-gray-200 bg-white shadow-2xl md:max-h-[88vh] md:rounded-3xl">
              <div className="shrink-0 border-b border-gray-200 px-4 py-4 md:px-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="text-base font-bold text-gray-950 md:text-lg md:text-gray-900">
                        利润费用编辑
                      </div>
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                        净调整 {formatAmount(draftExpenseAmount)} 元
                      </span>
                    </div>
                    <div className="mt-1 text-xs leading-5 text-gray-500 md:text-sm">
                      合同做完后，把倒短运费、加工费、送货运费、税务费用、销项开票成本等录入这里；加工费返还和进项票抵扣填正数，系统会自动冲减利润费用。
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    onClick={closeFeeEditor}
                    disabled={savingFees}
                    className="h-9 rounded-full px-3 text-sm font-semibold"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-5">
                <div className="rounded-[14px] border border-amber-100 bg-amber-50/50 px-3 py-3 md:rounded-2xl">
                  <div className="grid items-end gap-2 md:grid-cols-[160px_140px_minmax(0,1fr)_120px]">
                    <label className="block">
                      <div className="mb-1 text-[11px] font-medium text-gray-500">费用类型</div>
                      <select
                        value={draftFee.feeType}
                        onChange={(e) =>
                          setDraftFee((prev) => ({
                            ...prev,
                            feeType: e.target.value as ProfitFeeType,
                          }))
                        }
                        className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900"
                      >
                        {FEE_TYPE_OPTIONS.map((type) => (
                          <option key={type} value={type}>
                            {getProfitFeeTypeLabel(type)}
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
                        placeholder={getProfitFeeRemarkPlaceholder(draftFee.feeType)}
                        className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900"
                      />
                    </label>

                    <Button
                      variant="outline"
                      onClick={addFee}
                      disabled={savingFees}
                      className="h-10 rounded-xl px-4 text-sm font-semibold"
                    >
                      <Plus className="mr-1.5 h-4 w-4" />
                      添加到列表
                    </Button>
                  </div>
                </div>

                {fees.length === 0 ? (
                  <div className="mt-4 rounded-[14px] border border-dashed border-gray-200 bg-gray-50 px-4 py-5 text-sm text-gray-500 md:rounded-2xl">
                    暂无利润费用项。先在上方录入费用，再添加到下方列表。
                  </div>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    <div className="text-xs font-semibold text-gray-500">费用列表</div>
                    {fees.map((fee, index) => (
                      <div
                        key={`${fee.id || "new"}-${index}`}
                        className="rounded-[14px] border border-gray-200 bg-gray-50 px-3 py-3 md:rounded-2xl"
                      >
                        <div className="grid items-end gap-2 md:grid-cols-[160px_140px_minmax(0,1fr)_52px]">
                          <label className="block">
                            <div className="mb-1 text-[11px] font-medium text-gray-500">
                              费用类型
                            </div>
                            <select
                              value={fee.feeType}
                              onChange={(e) =>
                                updateFee(index, { feeType: e.target.value as ProfitFeeType })
                              }
                              className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900"
                            >
                              {FEE_TYPE_OPTIONS.map((type) => (
                                <option key={type} value={type}>
                                  {getProfitFeeTypeLabel(type)}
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
                              onChange={(e) =>
                                updateFee(index, {
                                  amount: e.target.value === "" ? null : Number(e.target.value),
                                })
                              }
                              className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900"
                            />
                          </label>

                          <label className="block">
                            <div className="mb-1 text-[11px] font-medium text-gray-500">备注</div>
                            <input
                              value={fee.remark || ""}
                              onChange={(e) => updateFee(index, { remark: e.target.value })}
                              placeholder={getProfitFeeRemarkPlaceholder(fee.feeType)}
                              className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900"
                            />
                          </label>

                          <div className="flex items-end">
                            <Button
                              variant="outline"
                              onClick={() => removeFee(index)}
                              disabled={savingFees}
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
              </div>

              <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-gray-200 bg-white px-4 py-4 pb-[calc(env(safe-area-inset-bottom)+16px)] md:flex md:justify-end md:px-5 md:pb-4">
                <Button
                  variant="outline"
                  onClick={closeFeeEditor}
                  disabled={savingFees}
                  className="h-9 rounded-full px-4 text-sm font-semibold"
                >
                  取消
                </Button>
                <Button
                  onClick={() => void handleSaveFees()}
                  disabled={savingFees}
                  className="h-9 rounded-full px-4 text-sm font-semibold"
                >
                  <Save className="mr-1.5 h-4 w-4" />
                  {savingFees ? "保存中..." : "保存费用"}
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </main>
    </>
  );
}
