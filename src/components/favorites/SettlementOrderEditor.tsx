// src/components/favorites/SettlementOrderEditor.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  AlertTriangle,
  ChevronDown,
  FileDown,
  Loader2,
  Lock,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  formatChineseUppercaseAmount,
  formatContractAmountRaw,
  toContractBlank,
} from "@/lib/contract-format";
import {
  buildSettlementOrderCopyText,
  formatSettlementAmount,
  formatSettlementDate,
  formatSettlementMoney,
  formatSettlementPaymentProgress,
  formatSettlementWeight,
  getPaymentMethodLabel,
  getSettlementPaymentCompletionText,
  getSettlementFeeTypeLabel,
  getSettlementPaymentStatusLabel,
  getSettlementPaymentStatusTone,
  getSettlementPaymentWarningText,
  getSettlementStatusLabel,
  getSettlementStatusTone,
} from "@/lib/settlement-order-format";
import type {
  SettlementFeeInput,
  SettlementFeeType,
  SettlementValidationStatus,
  SettlementOrderDetail,
  SettlementOrderStatus,
} from "@/types/settlement-order";
import { applyChineseFont } from "@/utils/jspdf-chinese-font";

type SettlementOrderEditorProps = {
  order: SettlementOrderDetail;
  onSaved: (order: SettlementOrderDetail) => void;
};

const FEE_TYPE_OPTIONS: SettlementFeeType[] = [
  "FREIGHT",
  "UNPACKING",
  "HOISTING",
  "WEIGHING",
  "PACKAGING",
  "OTHER",
];

const CUSTOMER_PDF_REMARK = "本单按实际发货重量结算，数量详见发货单";
function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function getPaymentStatus(paidAmount: number, totalAmount: number) {
  if (paidAmount <= 0) return "UNPAID" as const;
  if (paidAmount < totalAmount) return "PARTIAL" as const;
  return "PAID" as const;
}

function buildSummary(
  items: SettlementOrderDetail["items"],
  fees: SettlementFeeInput[],
  paidAmount: number
) {
  const cargoAmountRaw = items.reduce((sum, item) => sum + (item.amount || 0), 0);
  const totalFeesRaw = fees.reduce((sum, fee) => sum + (Number(fee.amount) || 0), 0);
  const cargoAmount = cargoAmountRaw > 0 ? round2(cargoAmountRaw) : 0;
  const totalFees = totalFeesRaw > 0 ? round2(totalFeesRaw) : 0;
  const totalAmount = round2(cargoAmount + totalFees);
  const unpaidAmount = round2(Math.max(0, totalAmount - paidAmount));
  const paymentStatus = getPaymentStatus(paidAmount, totalAmount);
  return { cargoAmount, totalFees, totalAmount, unpaidAmount, paymentStatus };
}

function createEmptyFeeDraft(): SettlementFeeInput {
  return {
    feeType: "FREIGHT",
    amount: null,
    remark: "",
    sortOrder: null,
  };
}

function formatSettlementTotalWeight(value?: number | null) {
  return formatSettlementWeight(value);
}

function StatusBadge({ status }: { status: SettlementOrderStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${getSettlementStatusTone(status)}`}
    >
      {getSettlementStatusLabel(status)}
    </span>
  );
}

function ValidationBadge({ status, text }: { status: SettlementValidationStatus; text: string }) {
  const tone =
    status === "ok"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : status === "warning"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-rose-200 bg-rose-50 text-rose-700";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${tone}`}
    >
      {text}
    </span>
  );
}

export default function SettlementOrderEditor({ order, onSaved }: SettlementOrderEditorProps) {
  const router = useRouter();
  const sellerContactName = order.sellerContactName || order.salesperson || "—";
  const sellerContactPhone = order.sellerContactPhone || "—";
  const [saving, setSaving] = useState(false);
  const [copying, setCopying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [closingShortfall, setClosingShortfall] = useState(false);
  const [showValidationDiffs, setShowValidationDiffs] = useState(false);
  const [settlementDate, setSettlementDate] = useState(order.settlementDate?.slice(0, 10) || "");
  const [remark, setRemark] = useState(order.remark || "");
  const [status, setStatus] = useState<SettlementOrderStatus>(order.status);
  const [fees, setFees] = useState<SettlementFeeInput[]>([]);
  const [draftFee, setDraftFee] = useState<SettlementFeeInput>(createEmptyFeeDraft);
  const [isEditingFees, setIsEditingFees] = useState(false);

  useEffect(() => {
    setSettlementDate(order.settlementDate?.slice(0, 10) || "");
    setRemark(order.remark || "");
    setStatus(order.status);
    setDraftFee(createEmptyFeeDraft());
    setIsEditingFees(false);
    setFees(
      order.fees.map((fee) => ({
        id: fee.id,
        feeType: fee.feeType,
        amount: fee.amount,
        remark: fee.remark,
        sortOrder: fee.sortOrder,
      }))
    );
  }, [order]);

  const isLocked = status === "SETTLED" || status === "ARCHIVED";
  const canStartEditFees = status === "DRAFT";
  const canEditFees = canStartEditFees && isEditingFees;
  const shouldShowFeesSection = canStartEditFees || fees.length > 0;
  const paidAmount = Number(order.paidAmount || 0);

  const summary = useMemo(
    () => buildSummary(order.items, fees, paidAmount),
    [fees, order.items, paidAmount]
  );
  const paymentSummary = useMemo(() => {
    const nextPaidAmount = Number(order.paymentSummary?.paidAmount || 0);
    const nextTotalAmount = Number(summary.totalAmount || 0);
    const acceptedShortfallAmount = Number(order.paymentSummary?.acceptedShortfallAmount || 0);
    const effectivePaidAmount = round2(nextPaidAmount + acceptedShortfallAmount);
    const nextUnpaidAmount = round2(Math.max(0, nextTotalAmount - nextPaidAmount));
    const nextOverpaidAmount =
      nextPaidAmount > nextTotalAmount ? round2(nextPaidAmount - nextTotalAmount) : 0;

    return {
      ...order.paymentSummary,
      totalAmount: nextTotalAmount,
      paidAmount: nextPaidAmount,
      unpaidAmount: nextUnpaidAmount,
      paymentStatus: getPaymentStatus(effectivePaidAmount, nextTotalAmount),
      isOverpaid: nextOverpaidAmount > 0,
      overpaidAmount: nextOverpaidAmount,
    };
  }, [order.paymentSummary, summary.totalAmount]);
  const validation = order.validation;

  const handleSave = async (nextStatus?: SettlementOrderStatus) => {
    if (saving) return;
    if (
      (nextStatus === "PENDING_CONFIRMATION" || nextStatus === "SETTLED") &&
      !validation.canConfirm
    ) {
      toast.error("发货校验未通过，请先查看差异或按发货单同步");
      setShowValidationDiffs(true);
      return;
    }

    try {
      setSaving(true);
      const res = await fetch(`/api/settlement-orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settlementDate: settlementDate || null,
          status: nextStatus || status,
          remark: remark.trim() || null,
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
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "保存失败");
      }

      onSaved(json.order as SettlementOrderDetail);
      setStatus((json.order as SettlementOrderDetail).status);
      setIsEditingFees(false);
      setDraftFee(createEmptyFeeDraft());
      toast.success(nextStatus === "PENDING_CONFIRMATION" ? "已提交结算确认" : "结算单已保存");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = async () => {
    if (exporting) return;
    if (!validation.canExport) {
      toast.error("发货校验未通过，暂不允许导出 PDF");
      return;
    }

    try {
      setExporting(true);
      const doc = new jsPDF({ unit: "mm", format: "a4" });
      await applyChineseFont(doc);
      doc.setFont("ArialUnicodeMS", "normal");

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const leftX = 16;
      const rightX = 108;
      const labelWidth = 22;
      const rowHeight = 7;
      const topMargin = 18;
      const bottomMargin = 18;

      const ensureSpace = (currentY: number, requiredHeight: number) => {
        if (currentY + requiredHeight <= pageHeight - bottomMargin) {
          return currentY;
        }
        doc.addPage();
        doc.setFont("ArialUnicodeMS", "normal");
        return topMargin;
      };

      const drawPair = (
        y: number,
        leftLabel: string,
        leftValue: string,
        rightLabel: string,
        rightValue: string
      ) => {
        doc.setFontSize(9.5);
        doc.text(leftLabel, leftX, y);
        doc.text(leftValue, leftX + labelWidth, y);
        doc.text(rightLabel, rightX, y);
        doc.text(rightValue, rightX + labelWidth, y);
      };

      doc.setFontSize(13);
      doc.setTextColor(75, 85, 99);
      doc.text("天津市钢信通商贸有限公司", pageWidth / 2, 20, { align: "center" });
      doc.setFontSize(20);
      doc.setTextColor(17, 24, 39);
      doc.text("结算单", pageWidth / 2, 30, { align: "center" });

      doc.setDrawColor(160, 160, 160);
      doc.line(16, 36, 194, 36);

      let headerY = 44;
      drawPair(
        headerY,
        "结算单号：",
        toContractBlank(order.settlementNo),
        "结算日期：",
        toContractBlank(
          formatSettlementDate(settlementDate || order.settlementDate || order.createdAt)
        )
      );
      headerY += rowHeight;
      drawPair(
        headerY,
        "合同编号：",
        toContractBlank(order.contractNo),
        "发货单号：",
        toContractBlank(order.deliveryNo)
      );
      headerY += rowHeight;
      drawPair(headerY, "客户名称：", toContractBlank(order.customerName), "", "");

      autoTable(doc, {
        startY: headerY + 8,
        head: [["No.", "产品名称", "规格", "重量", "单价", "金额"]],
        body: order.items.map((item, index) => [
          String(index + 1),
          item.productName,
          item.specification || "—",
          formatSettlementWeight(item.weight),
          formatSettlementMoney(item.unitPrice),
          formatSettlementMoney(item.amount),
        ]),
        styles: {
          font: "ArialUnicodeMS",
          fontStyle: "normal",
          fontSize: 8.8,
          cellPadding: 2.2,
          textColor: [31, 41, 55],
          lineColor: [180, 180, 180],
          lineWidth: 0.1,
        },
        headStyles: {
          fillColor: [55, 65, 81],
          textColor: [255, 255, 255],
          font: "ArialUnicodeMS",
          fontStyle: "normal",
          halign: "center",
          valign: "middle",
        },
        margin: { left: 14, right: 14 },
        columnStyles: {
          0: { cellWidth: 10, halign: "center" },
          1: { cellWidth: 36 },
          2: { cellWidth: 38 },
          3: { cellWidth: 22, halign: "center" },
          4: { cellWidth: 20, halign: "right" },
          5: { cellWidth: 32, halign: "right" },
        },
      });

      let currentY =
        (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ||
        headerY + 60;

      const positiveFees = fees.filter((fee) => Number(fee.amount || 0) > 0);

      if (positiveFees.length > 0) {
        currentY = ensureSpace(currentY + 10, 20 + fees.length * 8);
        autoTable(doc, {
          startY: currentY + 6,
          head: [["费用类型", "金额", "备注"]],
          body: positiveFees.map((fee) => [
            getSettlementFeeTypeLabel(fee.feeType),
            formatSettlementMoney(fee.amount),
            fee.remark || "—",
          ]),
          styles: {
            font: "ArialUnicodeMS",
            fontStyle: "normal",
            fontSize: 8.8,
            cellPadding: 2.2,
            textColor: [31, 41, 55],
            lineColor: [180, 180, 180],
            lineWidth: 0.1,
          },
          headStyles: {
            fillColor: [75, 85, 99],
            textColor: [255, 255, 255],
            font: "ArialUnicodeMS",
            fontStyle: "normal",
          },
          margin: { left: 14, right: 14 },
          columnStyles: {
            0: { cellWidth: 32 },
            1: { cellWidth: 24, halign: "right" },
            2: { cellWidth: 120 },
          },
        });
        currentY =
          (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ||
          currentY + 20;
      }

      const totalAmountRaw = formatContractAmountRaw(summary.totalAmount);
      const totalAmountText = totalAmountRaw ? `￥ ${totalAmountRaw} 元` : "￥ __________ 元";
      const summaryHeight = summary.totalFees > 0 ? 40 : 32;
      const dividerTopGap = 14;
      const dividerBottomGap = 10;
      const remarkLines = doc.splitTextToSize(`备注：${CUSTOMER_PDF_REMARK}`, 176);
      const remarkHeight = 8 + remarkLines.length * 5;
      const contactHeight = 16;
      const tailBlockHeight =
        summaryHeight + dividerTopGap + dividerBottomGap + remarkHeight + 10 + contactHeight;

      currentY = ensureSpace(currentY + 12, tailBlockHeight);
      currentY += 12;
      doc.setFontSize(10);
      doc.text(`货款金额：${formatSettlementAmount(summary.cargoAmount)}`, 14, currentY);
      let summaryY = currentY + 8;
      doc.text(`总重量：${formatSettlementTotalWeight(order.totalWeight)}`, 14, summaryY);
      summaryY += 8;
      if (summary.totalFees > 0) {
        doc.text(`费用合计：${formatSettlementAmount(summary.totalFees)}`, 14, summaryY);
        summaryY += 8;
      }
      doc.text(
        `应收总额（大写）：${formatChineseUppercaseAmount(summary.totalAmount)}`,
        14,
        summaryY
      );
      doc.text(`小写：${totalAmountText}`, 14, summaryY + 8);
      currentY += summaryHeight;

      currentY = ensureSpace(
        currentY,
        dividerTopGap + dividerBottomGap + remarkHeight + 10 + contactHeight
      );
      doc.setDrawColor(221, 221, 221);
      doc.setLineWidth(0.2);
      doc.line(14, currentY + dividerTopGap, pageWidth - 14, currentY + dividerTopGap);
      currentY += dividerTopGap + dividerBottomGap;

      doc.setFontSize(9.5);
      doc.setTextColor(107, 114, 128);
      doc.text(remarkLines, 14, currentY);
      currentY += remarkHeight + 10;
      doc.text(`联系人：${sellerContactName}`, 14, currentY);
      doc.text(`电话：${sellerContactPhone}`, 14, currentY + 6);

      doc.save(`结算单-${order.settlementNo}.pdf`);
    } catch (error) {
      console.error("导出结算单失败:", error);
      toast.error("导出 PDF 失败");
    } finally {
      setExporting(false);
    }
  };

  const handleCopy = async () => {
    if (copying) return;
    try {
      setCopying(true);
      await navigator.clipboard.writeText(
        buildSettlementOrderCopyText({
          ...order,
          settlementDate: settlementDate || order.settlementDate,
          remark: remark || null,
          status,
          fees: fees.map((fee, index) => ({
            id: fee.id || index + 1,
            settlementOrderId: order.id,
            feeType: fee.feeType,
            amount: fee.amount == null ? null : Number(fee.amount),
            remark: fee.remark || null,
            sortOrder: index,
            createdAt: order.createdAt,
            updatedAt: order.updatedAt,
          })),
          cargoAmount: summary.cargoAmount,
          totalFees: summary.totalFees,
          totalAmount: summary.totalAmount,
          unpaidAmount: summary.unpaidAmount,
          paymentStatus: summary.paymentStatus,
        })
      );
      toast.success("结算内容已复制");
    } catch {
      toast.error("复制失败");
    } finally {
      setCopying(false);
    }
  };

  const handleSyncFromDelivery = async () => {
    if (syncing) return;
    try {
      setSyncing(true);
      const res = await fetch(`/api/settlement-orders/${order.id}?action=sync-from-delivery`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "同步失败");
      }
      onSaved(json.order as SettlementOrderDetail);
      setShowValidationDiffs(false);
      toast.success("已按发货单同步");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "同步失败");
    } finally {
      setSyncing(false);
    }
  };

  const addFee = () => {
    if (!canEditFees) return;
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

  const updateFee = (index: number, patch: Partial<SettlementFeeInput>) => {
    if (!canEditFees) return;
    setFees((prev) =>
      prev.map((fee, feeIndex) => (feeIndex === index ? { ...fee, ...patch } : fee))
    );
  };

  const removeFee = (index: number) => {
    if (!canEditFees) return;
    setFees((prev) => prev.filter((_, feeIndex) => feeIndex !== index));
  };

  const openContract = () => {
    if (!order.contractId) {
      toast("该环节尚未生成", { icon: "⏳" });
      return;
    }
    router.push(`/favorites/contracts/${order.contractId}`);
  };

  const openDelivery = () => {
    router.push(`/favorites/delivery-orders/${order.deliveryOrderId}`);
  };

  const openReceivable = () => {
    router.push(`/favorites/receivables?settlementOrderId=${order.id}`);
  };

  const createPaymentRecord = () => {
    router.push(`/favorites/payment-records/create?settlementOrderId=${order.id}`);
  };

  const acceptShortfallAndClose = async () => {
    if (closingShortfall) return;
    if (Number(paymentSummary.pendingAmount || 0) <= 0) {
      toast.error("当前没有可抹零的挂账金额");
      return;
    }
    const remarkInput = window.prompt(
      `剩余 ${formatSettlementAmount(paymentSummary.pendingAmount)} 将按抹零完结。可填写备注：`,
      paymentSummary.shortfallRemark || "客户抹零，按尾款核销完结"
    );
    if (remarkInput === null) return;

    try {
      setClosingShortfall(true);
      const res = await fetch(`/api/settlement-orders/${order.id}?action=accept-shortfall`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ remark: remarkInput }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "抹零完结失败");
      }
      onSaved(json.order as SettlementOrderDetail);
      toast.success("已接受抹零并完结");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "抹零完结失败");
    } finally {
      setClosingShortfall(false);
    }
  };

  const revokeShortfall = async () => {
    if (closingShortfall) return;
    if (!paymentSummary.isShortfallAccepted) {
      toast.error("当前没有可撤销的抹零记录");
      return;
    }
    if (!window.confirm("确认撤销这笔抹零吗？撤销后会按真实已回款重新计算未回款金额。")) return;

    try {
      setClosingShortfall(true);
      const res = await fetch(`/api/settlement-orders/${order.id}?action=revoke-shortfall`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "撤销抹零失败");
      }
      onSaved(json.order as SettlementOrderDetail);
      toast.success("已撤销抹零");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "撤销抹零失败");
    } finally {
      setClosingShortfall(false);
    }
  };

  return (
    <>
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }

          body {
            background: #fff !important;
          }

          .no-print {
            display: none !important;
          }

          .print-shell {
            padding: 0 !important;
          }

          .print-sheet {
            width: 190mm;
            min-height: 277mm;
            margin: 0 auto;
            border: none !important;
            box-shadow: none !important;
            border-radius: 0 !important;
            padding: 0 !important;
            background: #fff !important;
          }

          .print-card {
            break-inside: avoid;
            page-break-inside: avoid;
            box-shadow: none !important;
          }
        }
      `}</style>

      <div className="print-shell space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-extrabold text-gray-900">结算单</h2>
            <StatusBadge status={status} />
            <span
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${getSettlementPaymentStatusTone(
                paymentSummary.paymentStatus
              )}`}
            >
              {getSettlementPaymentStatusLabel(paymentSummary.paymentStatus)}
            </span>
            <span className="text-sm text-gray-500">单号：{order.settlementNo}</span>
            {paymentSummary.isOverpaid ? (
              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                <AlertTriangle className="mr-1 h-3.5 w-3.5" />
                {getSettlementPaymentWarningText(paymentSummary)}
              </span>
            ) : null}
            {getSettlementPaymentCompletionText(paymentSummary) ? (
              <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                {getSettlementPaymentCompletionText(paymentSummary)}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-3">
            <Button
              variant="outline"
              onClick={handleCopy}
              disabled={copying}
              className="h-9 rounded-full px-4 text-sm font-semibold"
            >
              {copying ? "复制中..." : "复制内容"}
            </Button>
            <Button
              variant="outline"
              onClick={() => void handleExportPdf()}
              disabled={exporting || !validation.canExport}
              className="h-9 rounded-full px-4 text-sm font-semibold"
            >
              <FileDown className="mr-1.5 h-4 w-4" />
              {exporting ? "导出中..." : "导出 PDF"}
            </Button>
            <Button
              onClick={() => void handleSave()}
              disabled={saving}
              className="h-9 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black"
            >
              {saving ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-4 w-4" />
              )}
              保存
            </Button>
          </div>
        </div>

        <section className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-base font-bold text-gray-900">发货校验结果</div>
              <div className="mt-1 text-xs text-gray-500">
                校验产品、规格、重量、行数以及合同单价是否与发货单一致
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <ValidationBadge
                status={validation.status}
                text={
                  validation.status === "ok"
                    ? `✔ ${validation.summaryText}`
                    : validation.status === "warning"
                      ? `⚠ ${validation.summaryText}`
                      : `❌ ${validation.summaryText}`
                }
              />
              {validation.status !== "ok" ? (
                <Button
                  variant="outline"
                  onClick={() => setShowValidationDiffs((current) => !current)}
                  className="h-9 rounded-full px-4 text-sm font-semibold"
                >
                  <AlertTriangle className="mr-1.5 h-4 w-4" />
                  {showValidationDiffs ? "收起差异" : "查看差异"}
                  <ChevronDown
                    className={`ml-1.5 h-4 w-4 ${showValidationDiffs ? "rotate-180" : ""}`}
                  />
                </Button>
              ) : null}
              <Button
                variant="outline"
                onClick={() => void handleSyncFromDelivery()}
                disabled={syncing}
                className="h-9 rounded-full px-4 text-sm font-semibold"
              >
                {syncing ? "同步中..." : "按发货单同步"}
              </Button>
            </div>
          </div>

          {showValidationDiffs && validation.diffs.length > 0 ? (
            <div className="mt-4 overflow-x-auto rounded-2xl border border-gray-200">
              <table className="min-w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-700">
                    <th className="px-4 py-3 text-left font-semibold">产品</th>
                    <th className="px-4 py-3 text-right font-semibold">发货重量</th>
                    <th className="px-4 py-3 text-right font-semibold">结算重量</th>
                    <th className="px-4 py-3 text-left font-semibold">状态</th>
                  </tr>
                </thead>
                <tbody>
                  {validation.diffs.map((diff, index) => (
                    <tr key={`${diff.rowNo}-${index}`} className="border-t border-gray-200">
                      <td className="px-4 py-3 text-gray-900">
                        {diff.productLabel || `第${diff.rowNo}行`}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-700">
                        {formatSettlementWeight(diff.deliveryWeight)}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-700">
                        {diff.settlementWeight == null
                          ? "—"
                          : formatSettlementWeight(diff.settlementWeight)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                            diff.status === "warning"
                              ? "bg-amber-50 text-amber-700"
                              : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          {diff.reason}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>

        <div className="print-sheet rounded-[32px] border border-gray-200 bg-white p-6 shadow-sm md:p-8">
          <div className="print-card border-b border-gray-200 pb-6">
            <div className="text-center">
              <div className="text-2xl font-extrabold tracking-tight text-gray-900">
                天津市钢信通商贸有限公司
              </div>
              <div className="mt-1 text-sm text-gray-500">
                Tianjin Steel Xintong Trading Co., Ltd.
              </div>
              <div className="mt-5 text-3xl font-black text-gray-900">结算单</div>
              <div className="mt-1 text-sm uppercase tracking-[0.28em] text-gray-400">
                Settlement Statement
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-6">
              <section className="print-card rounded-3xl border border-gray-200 bg-white p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-base font-bold text-gray-900">基础信息</div>
                    <div className="mt-1 text-xs text-gray-500">
                      结算抬头以单号、客户、来源和结算日期为主。
                    </div>
                  </div>
                  <StatusBadge status={status} />
                </div>
                <div className="mt-5 rounded-3xl border border-gray-200 bg-gray-50/80 p-5">
                  <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
                    <div className="min-w-0">
                      <div className="text-[11px] tracking-wide text-gray-400">结算单号</div>
                      <div className="mt-1 truncate text-xs font-semibold text-gray-900">
                        {order.settlementNo}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={openDelivery}
                      className="min-w-0 text-left transition hover:opacity-80"
                    >
                      <div className="text-[11px] tracking-wide text-gray-400">发货单号</div>
                      <div className="mt-1 truncate text-sm font-semibold text-gray-900">
                        {order.deliveryNo || "—"}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={openContract}
                      className="min-w-0 text-left transition hover:opacity-80"
                    >
                      <div className="text-[11px] tracking-wide text-gray-400">合同编号</div>
                      <div className="mt-1 truncate text-sm font-semibold text-gray-900">
                        {order.contractNo || "—"}
                      </div>
                    </button>
                    <div className="min-w-0">
                      <div className="text-[11px] tracking-wide text-gray-400">客户名称</div>
                      <div className="mt-1 truncate text-sm font-semibold text-gray-900">
                        {order.customerName || "—"}
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 border-t border-gray-200 pt-4 md:grid-cols-2">
                    <label className="block min-w-0">
                      <div className="mb-1 text-[11px] tracking-wide text-gray-400">结算日期</div>
                      <input
                        value={settlementDate}
                        onChange={(e) => setSettlementDate(e.target.value)}
                        disabled={isLocked}
                        type="date"
                        className="h-10 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-100"
                      />
                    </label>
                    <div className="min-w-0">
                      <div className="text-[11px] tracking-wide text-gray-400">业务员</div>
                      <div className="mt-2 truncate text-sm font-semibold text-gray-900">
                        {order.salesperson || "—"}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] tracking-wide text-gray-400">回款状态</div>
                      <div className="mt-2 truncate text-sm font-semibold text-gray-900">
                        {getSettlementPaymentStatusLabel(paymentSummary.paymentStatus)}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] tracking-wide text-gray-400">创建时间</div>
                      <div className="mt-2 truncate text-sm font-semibold text-gray-900">
                        {formatSettlementDate(order.createdAt)}
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 border-t border-gray-200 pt-4">
                    <label className="block">
                      <div className="mb-1 text-[11px] tracking-wide text-gray-400">备注</div>
                      <textarea
                        value={remark}
                        onChange={(e) => setRemark(e.target.value)}
                        disabled={isLocked}
                        rows={2}
                        className="w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm outline-none focus:border-gray-900 disabled:bg-gray-100"
                        placeholder="填写结算备注"
                      />
                    </label>
                  </div>
                </div>
              </section>

              <section className="print-card rounded-3xl border border-gray-200 bg-white p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-base font-bold text-gray-900">结算明细</div>
                    <div className="mt-1 text-xs text-gray-500">
                      单价来自合同，数量和重量来自发货单，产品金额自动计算。
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">
                    <Lock className="h-3.5 w-3.5" />
                    明细锁定
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto rounded-2xl border border-gray-200">
                  <table className="min-w-[720px] border-collapse text-sm">
                    <thead>
                      <tr className="bg-gray-800 text-white">
                        <th className="w-12 whitespace-nowrap px-3 py-3 text-center font-semibold">
                          No.
                        </th>
                        <th className="min-w-[120px] px-4 py-3 text-left font-semibold">
                          产品名称
                        </th>
                        <th className="min-w-[120px] px-4 py-3 text-left font-semibold">规格</th>
                        <th className="w-32 whitespace-nowrap px-4 py-3 text-center font-semibold">
                          重量
                        </th>
                        <th className="w-28 whitespace-nowrap px-4 py-3 text-right font-semibold">
                          单价
                        </th>
                        <th className="w-36 whitespace-nowrap px-4 py-3 text-right font-semibold">
                          金额
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {order.items.map((item, index) => (
                        <tr
                          key={item.id}
                          className="border-b border-gray-200 align-top last:border-b-0"
                        >
                          <td className="whitespace-nowrap px-3 py-3 text-center text-sm font-medium text-gray-500">
                            {index + 1}
                          </td>
                          <td
                            className="px-4 py-3 font-semibold text-gray-900"
                            title="产品来源：发货单"
                          >
                            {item.productName}
                          </td>
                          <td className="px-4 py-3 text-gray-700" title="规格来源：发货单">
                            {item.specification || "—"}
                          </td>
                          <td
                            className="whitespace-nowrap px-4 py-3 text-center text-gray-700"
                            title="重量来源：发货单"
                          >
                            {formatSettlementWeight(item.weight)}
                          </td>
                          <td
                            className="whitespace-nowrap px-4 py-3 text-right text-gray-700"
                            title="单价来源：合同"
                          >
                            {formatSettlementMoney(item.unitPrice)}
                          </td>
                          <td
                            className="whitespace-nowrap px-4 py-3 text-right font-semibold text-gray-900"
                            title="产品金额自动计算，不可修改"
                          >
                            {formatSettlementMoney(item.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {shouldShowFeesSection ? (
                <section className="print-card rounded-3xl border border-gray-200 bg-white p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-base font-bold text-gray-900">费用区</div>
                      <div className="mt-1 text-xs text-gray-500">
                        仅支持补充费用。结算完成或归档后，费用区锁定。
                      </div>
                    </div>
                    {canStartEditFees ? (
                      <Button
                        variant="outline"
                        onClick={() => setIsEditingFees(true)}
                        disabled={isEditingFees}
                        className="no-print h-9 rounded-full px-4 text-sm font-semibold"
                      >
                        {isEditingFees ? "正在编辑费用" : "编辑费用"}
                      </Button>
                    ) : null}
                  </div>

                  {canEditFees ? (
                    <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <div className="grid items-end gap-3 md:grid-cols-[180px_160px_minmax(0,1fr)_120px]">
                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">费用类型</div>
                          <select
                            value={draftFee.feeType}
                            onChange={(e) =>
                              setDraftFee((prev) => ({
                                ...prev,
                                feeType: e.target.value as SettlementFeeType,
                              }))
                            }
                            className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                          >
                            {FEE_TYPE_OPTIONS.map((type) => (
                              <option key={type} value={type}>
                                {getSettlementFeeTypeLabel(type)}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">金额</div>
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
                            className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                          />
                        </label>

                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">备注</div>
                          <input
                            value={draftFee.remark || ""}
                            onChange={(e) =>
                              setDraftFee((prev) => ({ ...prev, remark: e.target.value }))
                            }
                            placeholder="填写费用备注"
                            className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                          />
                        </label>

                        <Button
                          variant="outline"
                          onClick={addFee}
                          className="no-print h-11 rounded-2xl px-4 text-sm font-semibold"
                        >
                          <Plus className="mr-1.5 h-4 w-4" />
                          添加到列表
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {fees.length === 0 ? (
                    <div className="mt-4 flex items-center justify-between rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-4 text-sm text-gray-500">
                      <span>暂无费用项。先在上方录入费用，再添加到下方列表。</span>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      <div className="text-xs font-semibold text-gray-500">费用列表</div>
                      {fees.map((fee, index) => (
                        <div
                          key={`${fee.id || "new"}-${index}`}
                          className="grid gap-3 rounded-2xl border border-gray-200 bg-gray-50 p-4 md:grid-cols-[180px_160px_minmax(0,1fr)_80px]"
                        >
                          <label className="block">
                            <div className="mb-1 text-xs text-gray-500">费用类型</div>
                            <select
                              value={fee.feeType}
                              disabled={!canEditFees}
                              onChange={(e) =>
                                updateFee(index, { feeType: e.target.value as SettlementFeeType })
                              }
                              className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-100"
                            >
                              {FEE_TYPE_OPTIONS.map((type) => (
                                <option key={type} value={type}>
                                  {getSettlementFeeTypeLabel(type)}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="block">
                            <div className="mb-1 text-xs text-gray-500">金额</div>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={fee.amount ?? ""}
                              disabled={!canEditFees}
                              onChange={(e) =>
                                updateFee(index, {
                                  amount: e.target.value === "" ? null : Number(e.target.value),
                                })
                              }
                              className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-100"
                            />
                          </label>

                          <label className="block">
                            <div className="mb-1 text-xs text-gray-500">备注</div>
                            <input
                              value={fee.remark || ""}
                              disabled={!canEditFees}
                              onChange={(e) => updateFee(index, { remark: e.target.value })}
                              placeholder="填写费用备注"
                              className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-100"
                            />
                          </label>

                          <div className="no-print flex items-end">
                            <Button
                              variant="outline"
                              onClick={() => removeFee(index)}
                              disabled={!canEditFees}
                              className="h-11 w-full rounded-2xl border-red-200 px-0 text-sm font-semibold text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ) : null}
            </div>

            <aside className="space-y-4">
              <section className="print-card rounded-3xl border border-gray-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-base font-bold text-gray-900">结算摘要</div>
                    <div className="mt-1 text-xs text-gray-500">
                      发给客户时以应收总额为准，回款状态仅内部跟踪。
                    </div>
                  </div>
                  <span
                    className={`shrink-0 whitespace-nowrap inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${getSettlementPaymentStatusTone(
                      paymentSummary.paymentStatus
                    )}`}
                  >
                    {getSettlementPaymentStatusLabel(paymentSummary.paymentStatus)}
                  </span>
                </div>

                <div className="mt-5 rounded-3xl bg-gray-900 p-5 text-white">
                  <div className="text-xs tracking-[0.2em] text-gray-400">应收总额</div>
                  <div className="mt-2 whitespace-nowrap text-xl font-extrabold tabular-nums">
                    {formatSettlementAmount(summary.totalAmount)}
                  </div>
                  <div className="mt-4 space-y-2 border-t border-white/15 pt-4 text-sm text-gray-200">
                    <div className="flex items-center justify-between gap-3">
                      <span className="shrink-0">总重量</span>
                      <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                        {formatSettlementTotalWeight(order.totalWeight)}
                      </span>
                    </div>
                    {summary.totalFees > 0 ? (
                      <>
                        <div className="flex items-center justify-between gap-3">
                          <span className="shrink-0">货款金额</span>
                          <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                            {formatSettlementAmount(summary.cargoAmount)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="shrink-0">费用合计</span>
                          <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                            {formatSettlementAmount(summary.totalFees)}
                          </span>
                        </div>
                      </>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 space-y-3 text-sm text-gray-700">
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0">已回款金额</span>
                    <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                      {formatSettlementAmount(paymentSummary.paidAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0">回款进度</span>
                    <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                      {formatSettlementPaymentProgress(paymentSummary)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100">
                    <div
                      className="h-2 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300"
                      style={{
                        width: `${Math.max(0, Math.min(100, paymentSummary.paymentProgress || 0))}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0">未回款金额</span>
                    <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                      {formatSettlementAmount(paymentSummary.unpaidAmount)}
                    </span>
                  </div>
                  {paymentSummary.pendingAmount > 0 ? (
                    <div className="flex items-center justify-between gap-3">
                      <span className="shrink-0">挂账零头</span>
                      <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                        {formatSettlementAmount(paymentSummary.pendingAmount)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0">回款笔数</span>
                    <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                      {paymentSummary.paymentRecordCount || 0} 笔
                    </span>
                  </div>
                </div>
                {paymentSummary.isOverpaid ? (
                  <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                    {getSettlementPaymentWarningText(paymentSummary)}
                  </div>
                ) : null}
                {paymentSummary.isShortfallAccepted ? (
                  <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                    已接受抹零完结，核销金额{" "}
                    {formatSettlementAmount(paymentSummary.acceptedShortfallAmount)}。
                    {paymentSummary.shortfallRemark ? ` ${paymentSummary.shortfallRemark}` : ""}
                  </div>
                ) : paymentSummary.pendingAmount > 0 ? (
                  <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                    当前还有 {formatSettlementAmount(paymentSummary.pendingAmount)}{" "}
                    挂账零头。收到尾款前会继续显示为“部分回款”。
                  </div>
                ) : null}
                <div className="mt-4 space-y-2 rounded-2xl border border-gray-200 bg-gray-50/80 px-4 py-3 text-sm text-gray-600">
                  <div className="grid grid-cols-[52px_minmax(0,1fr)] gap-2">
                    <span className="shrink-0 text-gray-400">备注</span>
                    <span>{CUSTOMER_PDF_REMARK}</span>
                  </div>
                  <div className="grid grid-cols-[52px_minmax(0,1fr)] gap-2">
                    <span className="shrink-0 text-gray-400">联系人</span>
                    <span className="truncate">{sellerContactName}</span>
                  </div>
                  <div className="grid grid-cols-[52px_minmax(0,1fr)] gap-2">
                    <span className="shrink-0 text-gray-400">电话</span>
                    <span className="whitespace-nowrap tabular-nums">{sellerContactPhone}</span>
                  </div>
                </div>
                {order.recentPaymentRecords.length > 0 ? (
                  <div className="mt-4 rounded-2xl border border-gray-200">
                    <div className="border-b border-gray-200 px-4 py-3 text-sm font-semibold text-gray-900">
                      最近回款记录
                    </div>
                    <div className="divide-y divide-gray-100">
                      {order.recentPaymentRecords.map((record) => (
                        <button
                          key={record.id}
                          type="button"
                          onClick={() => router.push(`/favorites/payment-records/${record.id}`)}
                          className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-gray-50"
                        >
                          <div>
                            <div className="text-sm font-semibold text-gray-900">
                              {record.paymentNo}
                            </div>
                            <div className="mt-1 text-xs text-gray-500">
                              {formatSettlementDate(record.paymentDate)} ·{" "}
                              {getPaymentMethodLabel(record.paymentMethod)}
                            </div>
                            {record.remark ? (
                              <div className="mt-1 text-xs text-gray-500">{record.remark}</div>
                            ) : null}
                          </div>
                          <div className="text-sm font-semibold text-gray-900">
                            {formatSettlementAmount(record.amount)}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-400">
                    暂无回款记录
                  </div>
                )}
                <div className="no-print mt-4 flex flex-col gap-3">
                  {paymentSummary.isShortfallAccepted ? (
                    <Button
                      variant="outline"
                      onClick={() => void revokeShortfall()}
                      disabled={closingShortfall}
                      className="h-10 rounded-full border-rose-200 text-sm font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      {closingShortfall ? "撤销中..." : "撤销抹零"}
                    </Button>
                  ) : paymentSummary.pendingAmount > 0 ? (
                    <Button
                      variant="outline"
                      onClick={() => void acceptShortfallAndClose()}
                      disabled={closingShortfall}
                      className="h-10 rounded-full border-emerald-200 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"
                    >
                      {closingShortfall ? "完结中..." : "接受抹零并完结"}
                    </Button>
                  ) : null}
                </div>
              </section>
            </aside>
          </div>

          <div className="no-print mt-6 flex flex-wrap justify-start gap-3 border-t border-gray-200 pt-6">
            <Button
              variant="outline"
              onClick={openDelivery}
              className="h-10 rounded-full px-5 text-sm font-semibold"
            >
              查看发货单
            </Button>
            <Button
              variant="outline"
              onClick={openContract}
              className="h-10 rounded-full px-5 text-sm font-semibold"
            >
              查看合同
            </Button>
            <Button
              onClick={() => void handleSave()}
              disabled={saving}
              className="h-10 rounded-full bg-gray-900 px-5 text-sm font-semibold text-white hover:bg-black"
            >
              保存草稿
            </Button>
            <Button
              variant="outline"
              onClick={createPaymentRecord}
              className="h-10 rounded-full px-5 text-sm font-semibold"
            >
              新增回款
            </Button>
            <Button
              variant="outline"
              onClick={openReceivable}
              className="h-10 rounded-full px-5 text-sm font-semibold"
            >
              查看回款记录
            </Button>
            <Button
              onClick={() => void handleSave("PENDING_CONFIRMATION")}
              disabled={saving || status !== "DRAFT" || !validation.canConfirm}
              className="h-10 rounded-full bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:bg-gray-300"
            >
              提交结算确认
            </Button>
            <Button
              onClick={() => void handleSave("SETTLED")}
              disabled={saving || status !== "PENDING_CONFIRMATION" || !validation.canConfirm}
              className="h-10 rounded-full bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:bg-gray-300"
            >
              标记结算完成
            </Button>
            <Button
              variant="outline"
              onClick={() => void handleSave("ARCHIVED")}
              disabled={saving || status !== "SETTLED"}
              className="h-10 rounded-full px-5 text-sm font-semibold"
            >
              归档
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
