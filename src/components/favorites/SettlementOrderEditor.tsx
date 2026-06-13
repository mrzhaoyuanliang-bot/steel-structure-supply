// src/components/favorites/SettlementOrderEditor.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  AlertTriangle,
  ChevronDown,
  Copy,
  FileDown,
  FileText,
  Lock,
  Plus,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  formatContractTaxRate,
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
  onBackToList?: () => void;
};

type SettlementItemDraft = Record<number, string>;

const FEE_TYPE_OPTIONS: SettlementFeeType[] = [
  "FREIGHT",
  "UNPACKING",
  "HOISTING",
  "WEIGHING",
  "PACKAGING",
  "OTHER",
];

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
  const totalWeightRaw = items.reduce((sum, item) => sum + (item.weight || 0), 0);
  const cargoAmountRaw = items.reduce((sum, item) => sum + (item.amount || 0), 0);
  const totalFeesRaw = fees.reduce((sum, fee) => sum + (Number(fee.amount) || 0), 0);
  const totalWeight = totalWeightRaw > 0 ? Math.round(totalWeightRaw * 1000) / 1000 : null;
  const cargoAmount = cargoAmountRaw > 0 ? round2(cargoAmountRaw) : 0;
  const totalFees = totalFeesRaw > 0 ? round2(totalFeesRaw) : 0;
  const totalAmount = round2(cargoAmount + totalFees);
  const unpaidAmount = round2(Math.max(0, totalAmount - paidAmount));
  const paymentStatus = getPaymentStatus(paidAmount, totalAmount);
  return { totalWeight, cargoAmount, totalFees, totalAmount, unpaidAmount, paymentStatus };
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

function toDraftWeightMap(items: SettlementOrderDetail["items"]): SettlementItemDraft {
  return items.reduce<SettlementItemDraft>((acc, item) => {
    acc[item.id] = item.weight == null ? "" : String(item.weight);
    return acc;
  }, {});
}

function parseDraftWeight(value: string) {
  const text = value.trim();
  if (!text) return null;
  const num = Number(text);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 1000) / 1000;
}

function calculateDraftAmount(weight: number | null, unitPrice: number | null) {
  if (weight == null || unitPrice == null) return null;
  return round2(weight * unitPrice);
}

function getSettlementPriceModeDisplayText(
  priceMode: SettlementOrderDetail["priceMode"],
  taxRate: number | null | undefined
) {
  if (priceMode === "INCLUDED") {
    const rateText = formatContractTaxRate(taxRate) || "13%";
    return `含税：${rateText}专票`;
  }
  if (priceMode === "EXCLUDED") return "不含税";
  return "—";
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

export default function SettlementOrderEditor({
  order,
  onSaved,
  onBackToList,
}: SettlementOrderEditorProps) {
  const router = useRouter();
  const sellerContactName = order.sellerContactName || order.salesperson || "—";
  const sellerContactPhone = order.sellerContactPhone || "—";
  const [saving, setSaving] = useState(false);
  const [copying, setCopying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [closingShortfall, setClosingShortfall] = useState(false);
  const [applyingAdvance, setApplyingAdvance] = useState(false);
  const [showValidationDiffs, setShowValidationDiffs] = useState(false);
  const [settlementDate, setSettlementDate] = useState(order.settlementDate?.slice(0, 10) || "");
  const [remark, setRemark] = useState(order.remark || "");
  const [status, setStatus] = useState<SettlementOrderStatus>(order.status);
  const [fees, setFees] = useState<SettlementFeeInput[]>([]);
  const [draftFee, setDraftFee] = useState<SettlementFeeInput>(createEmptyFeeDraft);
  const [itemDrafts, setItemDrafts] = useState<SettlementItemDraft>(() =>
    toDraftWeightMap(order.items)
  );
  const [isEditingFees, setIsEditingFees] = useState(false);

  useEffect(() => {
    setSettlementDate(order.settlementDate?.slice(0, 10) || "");
    setRemark(order.remark || "");
    setStatus(order.status);
    setDraftFee(createEmptyFeeDraft());
    setItemDrafts(toDraftWeightMap(order.items));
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
  const canEditItemWeights = status === "DRAFT";
  const canStartEditFees = status === "DRAFT";
  const canEditFees = canStartEditFees && isEditingFees;
  const shouldShowFeesSection = canStartEditFees || fees.length > 0;
  const paidAmount = Number(order.paidAmount || 0);
  const currentItems = useMemo(
    () =>
      order.items.map((item) => {
        const draftValue = itemDrafts[item.id];
        if (draftValue === undefined) return item;
        const nextWeight = parseDraftWeight(draftValue);
        return {
          ...item,
          weight: nextWeight,
          amount: calculateDraftAmount(nextWeight, item.unitPrice),
        };
      }),
    [itemDrafts, order.items]
  );

  const summary = useMemo(
    () => buildSummary(currentItems, fees, paidAmount),
    [currentItems, fees, paidAmount]
  );
  const hasInvalidItemWeight = useMemo(
    () =>
      Object.values(itemDrafts).some(
        (value) => value.trim() !== "" && parseDraftWeight(value) == null
      ),
    [itemDrafts]
  );
  const paymentSummary = useMemo(() => {
    const nextPaidAmount = Number(order.paymentSummary?.paidAmount || 0);
    const nextTotalAmount = Number(summary.totalAmount || 0);
    const acceptedShortfallAmount = Number(order.paymentSummary?.acceptedShortfallAmount || 0);
    const effectivePaidAmount = round2(nextPaidAmount + acceptedShortfallAmount);
    const nextUnpaidAmount = round2(Math.max(0, nextTotalAmount - effectivePaidAmount));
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
  const canCreatePaymentRecord =
    paymentSummary.paymentStatus !== "PAID" &&
    !paymentSummary.isShortfallAccepted &&
    status !== "ARCHIVED";
  const canSaveDraft = status === "DRAFT";
  const canSubmitConfirmation = status === "DRAFT";
  const canMarkSettled = status === "PENDING_CONFIRMATION";
  const canArchive = status === "SETTLED";
  const availableAdvanceAmount = Number(order.availableAdvanceAmount || 0);
  const canApplyAdvance =
    availableAdvanceAmount > 0 &&
    Number(paymentSummary.pendingAmount || 0) > 0 &&
    availableAdvanceAmount <= Number(paymentSummary.pendingAmount || 0) + 0.001;
  const settlementPriceModeText = useMemo(
    () => getSettlementPriceModeDisplayText(order.priceMode, order.taxRate),
    [order.priceMode, order.taxRate]
  );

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
    if (hasInvalidItemWeight) {
      toast.error("请先修正无效的结算重量");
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
          items: canEditItemWeights
            ? currentItems.map((item) => ({
                id: item.id,
                weight: item.weight,
              }))
            : undefined,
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
      const sideMargin = 16;
      const contentWidth = pageWidth - sideMargin * 2;
      const topMargin = 12;
      const bottomMargin = 14;
      const cardPadding = 6;
      const labelColor = [102, 122, 152] as const;
      const textColor = [43, 61, 91] as const;
      const borderColor = [225, 232, 242] as const;
      const darkHead = [35, 45, 66] as const;

      const ensureSpace = (currentY: number, requiredHeight: number) => {
        if (currentY + requiredHeight <= pageHeight - bottomMargin) {
          return currentY;
        }
        doc.addPage();
        doc.setFont("ArialUnicodeMS", "normal");
        return topMargin;
      };

      const drawSectionBox = (x: number, y: number, width: number, height: number) => {
        doc.setDrawColor(...borderColor);
        doc.setLineWidth(0.35);
        doc.rect(x, y, width, height, "S");
      };

      const drawPair = (
        y: number,
        leftLabel: string,
        leftValue: string,
        rightLabel: string,
        rightValue: string
      ) => {
        const leftX = sideMargin + cardPadding;
        const rightX = sideMargin + contentWidth / 2 + 4;
        const labelWidth = 18;
        doc.setFontSize(10);
        doc.setTextColor(...labelColor);
        doc.text(leftLabel, leftX, y);
        doc.setTextColor(...textColor);
        doc.text(doc.splitTextToSize(leftValue || "—", 62), leftX + labelWidth, y);

        if (rightLabel) {
          doc.setTextColor(...labelColor);
          doc.text(rightLabel, rightX, y);
          doc.setTextColor(...textColor);
          doc.text(doc.splitTextToSize(rightValue || "—", 46), rightX + labelWidth, y);
        }
      };

      const headerY = topMargin;
      const headerHeight = 18;
      doc.setFontSize(16.5);
      doc.setTextColor(...textColor);
      doc.text("天津市钢信通商贸有限公司", pageWidth / 2, headerY + 4.5, { align: "center" });
      doc.setFontSize(13.5);
      doc.setTextColor(30, 41, 59);
      doc.text("结算单", pageWidth / 2, headerY + 13.5, { align: "center" });
      doc.setFontSize(10);
      doc.setTextColor(95, 119, 155);
      doc.text(`结算单号：${toContractBlank(order.settlementNo)}`, pageWidth / 2, headerY + 18, {
        align: "center",
      });

      const dividerY = headerY + headerHeight + 5;
      doc.setDrawColor(226, 233, 243);
      doc.setLineWidth(0.45);
      doc.line(sideMargin, dividerY, pageWidth - sideMargin, dividerY);

      const infoCardY = dividerY + 4;
      const infoCardHeight = 25;
      drawSectionBox(sideMargin, infoCardY, contentWidth, infoCardHeight);
      const pdfSettlementPriceModeText = getSettlementPriceModeDisplayText(
        order.priceMode,
        order.taxRate
      );

      let infoY = infoCardY + 7;
      drawPair(
        infoY,
        "结算单号：",
        toContractBlank(order.settlementNo),
        "结算日期：",
        toContractBlank(
          formatSettlementDate(settlementDate || order.settlementDate || order.createdAt)
        )
      );
      infoY += 6;
      drawPair(
        infoY,
        "合同编号：",
        toContractBlank(order.contractNo),
        "发货单号：",
        toContractBlank(order.deliveryNo)
      );
      infoY += 6;
      drawPair(
        infoY,
        "客户名称：",
        toContractBlank(order.customerName),
        "税票口径：",
        toContractBlank(pdfSettlementPriceModeText)
      );

      autoTable(doc, {
        startY: infoCardY + infoCardHeight + 4,
        tableWidth: contentWidth,
        head: [["No.", "产品名称", "规格", "重量", "单价", "金额"]],
        body: currentItems.map((item, index) => [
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
          cellPadding: { top: 2.5, right: 2.2, bottom: 2.5, left: 2.2 },
          textColor: [44, 62, 92],
          lineColor: [206, 214, 226],
          lineWidth: 0.15,
        },
        headStyles: {
          fillColor: [...darkHead],
          textColor: [255, 255, 255],
          font: "ArialUnicodeMS",
          fontStyle: "normal",
          halign: "center",
          valign: "middle",
        },
        alternateRowStyles: {
          fillColor: [250, 252, 255],
        },
        bodyStyles: {
          fillColor: [255, 255, 255],
        },
        margin: { left: sideMargin, right: sideMargin },
        columnStyles: {
          0: { cellWidth: 10, halign: "center" },
          1: { cellWidth: 36 },
          2: { cellWidth: 36 },
          3: { cellWidth: 24, halign: "center" },
          4: { cellWidth: 26, halign: "right" },
          5: { cellWidth: 46, halign: "right" },
        },
      });

      let currentY =
        (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ||
        infoCardY + infoCardHeight + 60;

      const positiveFees = fees.filter((fee) => Number(fee.amount || 0) > 0);

      if (positiveFees.length > 0) {
        currentY = ensureSpace(currentY + 10, 20 + positiveFees.length * 8);
        doc.setFontSize(9.5);
        doc.setTextColor(...labelColor);
        doc.text("费用明细", sideMargin, currentY + 4);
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
            cellPadding: { top: 2.5, right: 2.2, bottom: 2.5, left: 2.2 },
            textColor: [44, 62, 92],
            lineColor: [206, 214, 226],
            lineWidth: 0.15,
          },
          headStyles: {
            fillColor: [...darkHead],
            textColor: [255, 255, 255],
            font: "ArialUnicodeMS",
            fontStyle: "normal",
            halign: "center",
            valign: "middle",
          },
          alternateRowStyles: {
            fillColor: [250, 252, 255],
          },
          bodyStyles: {
            fillColor: [255, 255, 255],
          },
          margin: { left: sideMargin, right: sideMargin },
          columnStyles: {
            0: { cellWidth: 32 },
            1: { cellWidth: 24, halign: "right" },
            2: { cellWidth: 122 },
          },
        });
        currentY =
          (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ||
          currentY + 20;
      }

      const totalAmountRaw = formatContractAmountRaw(summary.totalAmount);
      const totalAmountText = totalAmountRaw ? `￥ ${totalAmountRaw} 元` : "￥ __________ 元";
      const hasFees = summary.totalFees > 0;
      const summaryHeight = hasFees ? 40 : 30;
      const contactHeight = 12;
      const tailBlockHeight = summaryHeight + 6 + contactHeight;

      currentY = ensureSpace(currentY + 6, tailBlockHeight);
      currentY += 6;
      drawSectionBox(sideMargin, currentY, contentWidth, summaryHeight);
      doc.setFontSize(10);
      doc.setTextColor(...labelColor);
      let summaryY = currentY + 7;
      if (hasFees) {
        doc.text(
          `货款金额：${formatSettlementAmount(summary.cargoAmount)}`,
          sideMargin + cardPadding,
          summaryY
        );
        summaryY += 8;
      }
      doc.text(
        `总重量：${formatSettlementTotalWeight(summary.totalWeight)}`,
        sideMargin + cardPadding,
        summaryY
      );
      summaryY += 8;
      if (hasFees) {
        doc.text(
          `费用合计：${formatSettlementAmount(summary.totalFees)}`,
          sideMargin + cardPadding,
          summaryY
        );
        summaryY += 8;
      }
      doc.text(
        `应收总额（大写）：${formatChineseUppercaseAmount(summary.totalAmount)}`,
        sideMargin + cardPadding,
        summaryY
      );
      doc.text(`小写：${totalAmountText}`, sideMargin + cardPadding, summaryY + 8);
      currentY += summaryHeight;

      doc.setFontSize(9.5);
      doc.setTextColor(...labelColor);
      currentY = ensureSpace(currentY + 6, contactHeight);
      currentY += 6;
      doc.text(`联系人：${sellerContactName}`, sideMargin + cardPadding, currentY);
      doc.text(`电话：${sellerContactPhone}`, sideMargin + cardPadding, currentY + 6);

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
          totalWeight: summary.totalWeight,
          items: currentItems,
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

  const updateItemWeight = (itemId: number, value: string) => {
    if (isLocked) return;
    setItemDrafts((prev) => ({ ...prev, [itemId]: value }));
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
    if (!canCreatePaymentRecord) {
      toast("当前结算单收款已完结，无需新增收款");
      return;
    }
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
    if (!window.confirm("确认撤销这笔抹零吗？撤销后会按真实已收款重新计算未收款金额。")) return;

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

  const applyContractAdvance = async () => {
    if (applyingAdvance) return;
    if (!canApplyAdvance) {
      toast.error("当前预收款不能整笔抵扣，请先拆分收款记录");
      return;
    }
    if (
      !window.confirm(
        `确认将合同预收款 ${formatSettlementAmount(availableAdvanceAmount)} 抵扣到本结算单吗？`
      )
    ) {
      return;
    }

    try {
      setApplyingAdvance(true);
      const res = await fetch(`/api/settlement-orders/${order.id}?action=apply-contract-advance`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "抵扣失败");
      }
      onSaved(json.order as SettlementOrderDetail);
      toast.success("已抵扣合同预收款");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "抵扣失败");
    } finally {
      setApplyingAdvance(false);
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

      <div className="print-shell space-y-4 md:space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-gray-200 bg-white p-4 md:rounded-3xl md:p-5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-bold text-gray-950 md:text-2xl md:font-extrabold md:text-gray-900">
              结算单
            </h2>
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

          <div className="hidden w-full grid-cols-2 gap-2 md:flex md:w-auto md:flex-wrap md:gap-3">
            <Button
              variant="outline"
              onClick={handleCopy}
              disabled={copying}
              className="h-9 rounded-full px-3 text-xs font-semibold md:px-4 md:text-sm"
            >
              {copying ? "复制中" : "复制"}
            </Button>
            <Button
              variant="outline"
              onClick={() => void handleExportPdf()}
              disabled={exporting || !validation.canExport}
              className="h-9 rounded-full px-3 text-xs font-semibold md:px-4 md:text-sm"
            >
              <FileDown className="mr-1 h-3.5 w-3.5 md:mr-1.5 md:h-4 md:w-4" />
              {exporting ? "导出中" : "PDF"}
            </Button>
          </div>
        </div>

        <section className="rounded-[16px] border border-gray-200 bg-white p-4 md:rounded-3xl md:p-5">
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

        <div className="print-sheet rounded-[16px] border border-gray-200 bg-white p-4 md:rounded-[32px] md:p-8">
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-6">
              <section className="print-card rounded-[16px] border border-gray-200 bg-white p-4 md:rounded-3xl md:p-5 xl:min-h-[398px]">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-base font-bold text-gray-900">基础信息</div>
                    <div className="mt-1 text-xs text-gray-500">
                      结算抬头以单号、客户、来源和结算日期为主。
                    </div>
                  </div>
                  <StatusBadge status={status} />
                </div>
                <div className="mt-4 rounded-[14px] border border-gray-200 bg-gray-50/80 p-4 md:mt-5 md:rounded-3xl md:p-5">
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-x-6 md:gap-y-4">
                    <div className="min-w-0 rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                      <div className="text-[11px] tracking-wide text-gray-400">结算单号</div>
                      <div className="mt-1 truncate text-xs font-semibold text-gray-950 md:text-gray-900">
                        {order.settlementNo}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={openDelivery}
                      className="min-w-0 rounded-xl bg-white px-3 py-3 text-left transition hover:opacity-80 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none"
                    >
                      <div className="text-[11px] tracking-wide text-gray-400">发货单号</div>
                      <div className="mt-1 truncate text-xs font-semibold text-gray-950 md:text-sm md:text-gray-900">
                        {order.deliveryNo || "—"}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={openContract}
                      className="col-span-2 min-w-0 rounded-xl bg-white px-3 py-3 text-left transition hover:opacity-80 md:col-span-1 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none"
                    >
                      <div className="text-[11px] tracking-wide text-gray-400">合同编号</div>
                      <div className="mt-1 truncate text-sm font-semibold text-gray-950 md:text-gray-900">
                        {order.contractNo || "—"}
                      </div>
                    </button>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-gray-200 pt-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)] md:gap-x-6 md:gap-y-4">
                    <div className="col-span-2 min-w-0 rounded-xl bg-white px-3 py-3 md:col-span-1 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                      <div className="text-[11px] tracking-wide text-gray-400">客户名称</div>
                      <div className="mt-1 truncate text-sm font-semibold text-gray-950 md:text-gray-900">
                        {order.customerName || "—"}
                      </div>
                    </div>
                    <div className="col-span-2 min-w-0 rounded-xl bg-white px-3 py-3 md:col-span-1 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                      <div className="text-[11px] tracking-wide text-gray-400">税票口径</div>
                      <div className="mt-1 truncate text-sm font-semibold text-gray-950 md:text-gray-900">
                        {settlementPriceModeText}
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-gray-200 pt-4 md:grid-cols-2 md:gap-x-6 md:gap-y-4">
                    <div className="min-w-0 rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                      <div className="text-[11px] tracking-wide text-gray-400">业务员</div>
                      <div className="mt-1 truncate text-sm font-semibold text-gray-950 md:mt-2 md:text-gray-900">
                        {order.salesperson || "—"}
                      </div>
                    </div>
                    <div className="min-w-0 rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                      <div className="text-[11px] tracking-wide text-gray-400">创建时间</div>
                      <div className="mt-1 truncate text-sm font-semibold text-gray-950 md:mt-2 md:text-gray-900">
                        {formatSettlementDate(order.createdAt)}
                      </div>
                    </div>
                    <div className="min-w-0 rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                      <div className="text-[11px] tracking-wide text-gray-400">收款状态</div>
                      <div className="mt-1 truncate text-sm font-semibold text-gray-950 md:mt-2 md:text-gray-900">
                        {getSettlementPaymentStatusLabel(paymentSummary.paymentStatus)}
                      </div>
                    </div>
                    <label className="block min-w-0 rounded-xl bg-white px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                      <div className="mb-1 text-[11px] tracking-wide text-gray-400">结算日期</div>
                      <input
                        value={settlementDate}
                        onChange={(e) => setSettlementDate(e.target.value)}
                        disabled={isLocked}
                        type="date"
                        className="h-10 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-100"
                      />
                    </label>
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

              <section className="print-card rounded-[16px] border border-gray-200 bg-white p-4 md:rounded-3xl md:p-5 md:shadow-none">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-base font-bold text-gray-900">结算明细表</div>
                    <div className="mt-1 text-xs leading-5 text-gray-500">
                      {canEditItemWeights
                        ? "单价来自合同，重量默认取发货单，可按结算口径调整。"
                        : "结算确认后明细重量锁定，金额按确认重量计算。"}
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-semibold text-gray-600 md:gap-2 md:px-3 md:text-xs">
                    <Lock className="h-3.5 w-3.5" />
                    {canEditItemWeights ? "产品/单价锁定" : "明细已锁定"}
                  </div>
                </div>

                <div className="mt-4 space-y-3 md:hidden">
                  {currentItems.map((item, index) => {
                    const draftValue = itemDrafts[item.id] ?? "";
                    const draftWeight = parseDraftWeight(draftValue);
                    const isWeightInvalid = draftValue.trim() !== "" && draftWeight == null;
                    return (
                      <article
                        key={item.id}
                        className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
                      >
                        <div className="grid grid-cols-2 bg-slate-50">
                          <div className="min-w-0 px-4 py-3">
                            <div className="break-words text-sm font-bold leading-6 text-slate-900">
                              {index + 1}. {item.productName}
                            </div>
                          </div>
                          <div className="px-4 py-3 text-left text-sm font-semibold leading-6 text-slate-500">
                            规格：{item.specification || "—"}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 border-t border-slate-100">
                          <div className="px-4 py-3">
                            <div className="flex items-center justify-between gap-3">
                              <div className="shrink-0 text-[11px] text-slate-500">单价</div>
                              <div className="min-w-0 text-right text-sm font-semibold text-slate-950">
                                {formatSettlementMoney(item.unitPrice)}
                              </div>
                            </div>
                          </div>
                          <div className="px-4 py-3">
                            <div className="flex items-center justify-between gap-3">
                              <div className="shrink-0 text-[11px] text-slate-500">计税方式</div>
                              <div className="min-w-0 text-right text-sm font-semibold text-slate-700">
                                {settlementPriceModeText}
                              </div>
                            </div>
                          </div>
                          <div className="px-4 py-3">
                            {canEditItemWeights ? (
                              <div>
                                <div className="mb-1 text-[11px] text-slate-500">结算重量</div>
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  step="0.001"
                                  min="0.001"
                                  value={draftValue}
                                  onChange={(e) => updateItemWeight(item.id, e.target.value)}
                                  className={`h-10 w-full rounded-[12px] border bg-white px-3 text-right text-sm font-semibold outline-none focus:border-gray-900 ${
                                    isWeightInvalid
                                      ? "border-rose-300 text-rose-600"
                                      : "border-slate-200 text-slate-950"
                                  }`}
                                />
                                {isWeightInvalid ? (
                                  <div className="mt-1 text-right text-xs text-rose-500">
                                    请输入有效吨数
                                  </div>
                                ) : null}
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-3">
                                <div className="shrink-0 text-[11px] text-slate-500">结算重量</div>
                                <div className="min-w-0 text-right text-sm font-semibold text-slate-950">
                                  {formatSettlementWeight(item.weight)}
                                </div>
                              </div>
                            )}
                          </div>
                          <div className="px-4 py-3">
                            <div className="flex items-center justify-between gap-3">
                              <div className="shrink-0 text-[11px] text-slate-500">发货重量</div>
                              <div className="min-w-0 text-right text-sm font-semibold text-slate-950">
                                {formatSettlementWeight(item.weight)}
                              </div>
                            </div>
                          </div>
                          <div className="px-4 py-3">
                            <div className="flex items-center justify-between gap-3">
                              <div className="shrink-0 text-[11px] text-slate-500">金额</div>
                              <div className="min-w-0 text-right text-sm font-black tracking-tight text-slate-950">
                                {formatSettlementMoney(item.amount)}
                              </div>
                            </div>
                          </div>
                          <div className="px-4 py-3">
                            <div className="flex items-center justify-between gap-3">
                              <div className="shrink-0 text-[11px] text-slate-500">备注</div>
                              <div className="min-w-0 break-words text-right text-sm font-semibold text-slate-700">
                                {item.remark || "—"}
                              </div>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                <div className="mt-4 hidden overflow-hidden rounded-2xl border border-slate-200 md:block">
                  <div className="overflow-x-auto">
                    <table className="min-w-full table-fixed border-collapse text-sm">
                      <colgroup>
                        <col className="w-[8%]" />
                        <col className="w-[22%]" />
                        <col className="w-[20%]" />
                        <col className="w-[18%]" />
                        <col className="w-[14%]" />
                        <col className="w-[18%]" />
                      </colgroup>
                      <thead>
                        <tr className="bg-slate-100 text-left text-sm text-slate-700">
                          <th className="border-b border-slate-200 px-4 py-3 text-center font-semibold">
                            行号
                          </th>
                          <th className="border-b border-slate-200 px-4 py-3 font-semibold">
                            产品
                          </th>
                          <th className="border-b border-slate-200 px-4 py-3 font-semibold">
                            规格
                          </th>
                          <th className="border-b border-slate-200 px-4 py-3 text-right font-semibold">
                            重量
                          </th>
                          <th className="border-b border-slate-200 px-4 py-3 text-right font-semibold">
                            单价
                          </th>
                          <th className="border-b border-slate-200 px-4 py-3 text-right font-semibold">
                            金额
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {currentItems.map((item, index) => {
                          const draftValue = itemDrafts[item.id] ?? "";
                          const draftWeight = parseDraftWeight(draftValue);
                          const isWeightInvalid = draftValue.trim() !== "" && draftWeight == null;
                          return (
                            <tr
                              key={item.id}
                              className="border-b border-slate-100 bg-white text-slate-700 transition-colors hover:bg-slate-50/80 last:border-b-0"
                            >
                              <td className="border-b border-slate-100 px-4 py-4 text-center align-top font-semibold text-slate-900">
                                {index + 1}
                              </td>
                              <td
                                className="border-b border-slate-100 px-4 py-4 align-top font-semibold text-slate-950"
                                title="产品来源：发货单"
                              >
                                {item.productName}
                              </td>
                              <td
                                className="border-b border-slate-100 px-4 py-4 align-top text-slate-700"
                                title="规格来源：发货单"
                              >
                                {item.specification || "—"}
                              </td>
                              <td
                                className="border-b border-slate-100 px-4 py-4 text-right align-top text-slate-700"
                                title="默认来源：发货单，可手动调整结算重量"
                              >
                                <div className="space-y-2">
                                  {canEditItemWeights ? (
                                    <input
                                      type="number"
                                      inputMode="decimal"
                                      step="0.001"
                                      min="0.001"
                                      value={draftValue}
                                      onChange={(e) => updateItemWeight(item.id, e.target.value)}
                                      className={`h-11 w-full rounded-2xl border bg-white px-4 text-right text-sm outline-none focus:border-gray-900 ${
                                        isWeightInvalid
                                          ? "border-rose-300 text-rose-600"
                                          : "border-slate-200"
                                      }`}
                                    />
                                  ) : (
                                    <span className="font-semibold text-slate-900">
                                      {formatSettlementWeight(item.weight)}
                                    </span>
                                  )}
                                  {isWeightInvalid ? (
                                    <div className="text-xs text-rose-500">请输入有效吨数</div>
                                  ) : null}
                                </div>
                              </td>
                              <td
                                className="border-b border-slate-100 px-4 py-4 text-right align-top text-slate-700"
                                title="单价来源：合同"
                              >
                                <span className="font-semibold text-slate-900">
                                  {formatSettlementMoney(item.unitPrice)}
                                </span>
                              </td>
                              <td
                                className="border-b border-slate-100 px-4 py-4 text-right align-top"
                                title="产品金额自动计算，不可修改"
                              >
                                <span className="text-lg font-black tracking-tight text-slate-950">
                                  {formatSettlementMoney(item.amount)}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>

              {shouldShowFeesSection ? (
                <section className="print-card rounded-[16px] border border-gray-200 bg-white p-4 md:rounded-3xl md:p-5 md:shadow-none">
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
                    <div className="mt-4 rounded-[14px] border border-slate-200 bg-slate-50 p-3.5 md:rounded-2xl md:p-4">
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
                    <div className="mt-4 flex items-center justify-between rounded-[14px] border border-dashed border-gray-200 bg-gray-50 px-4 py-4 text-sm text-gray-500 md:rounded-2xl">
                      <span>暂无费用项。先在上方录入费用，再添加到下方列表。</span>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      <div className="text-xs font-semibold text-gray-500">费用列表</div>
                      {fees.map((fee, index) => (
                        <div
                          key={`${fee.id || "new"}-${index}`}
                          className="grid gap-3 rounded-[14px] border border-gray-200 bg-gray-50 p-3.5 md:grid-cols-[180px_160px_minmax(0,1fr)_80px] md:rounded-2xl md:p-4"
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
              <section className="print-card rounded-[16px] border border-gray-200 bg-white p-4 md:rounded-3xl md:p-5 md:shadow-none xl:min-h-[398px]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-base font-bold text-gray-900">结算摘要</div>
                    <div className="mt-1 text-xs leading-5 text-gray-500">
                      发给客户时以应收总额为准，收款状态仅内部跟踪。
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

                <div className="mt-4 rounded-[14px] bg-gray-900 p-4 text-white md:mt-5 md:rounded-3xl md:p-5">
                  <div className="text-xs tracking-[0.2em] text-gray-400">应收总额</div>
                  <div className="mt-2 whitespace-nowrap text-lg font-bold tabular-nums md:text-xl md:font-extrabold">
                    {formatSettlementAmount(summary.totalAmount)}
                  </div>
                  <div className="mt-4 space-y-2 border-t border-white/15 pt-4 text-sm text-gray-200">
                    <div className="flex items-center justify-between gap-3">
                      <span className="shrink-0">总重量</span>
                      <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                        {formatSettlementTotalWeight(summary.totalWeight)}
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

                <div className="mt-4 space-y-2.5 text-sm text-gray-700">
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0">已收款金额</span>
                    <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                      {formatSettlementAmount(paymentSummary.paidAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0">收款进度</span>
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
                    <span className="shrink-0">
                      {paymentSummary.isShortfallAccepted ? "核销后未收款" : "未收款金额"}
                    </span>
                    <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                      {formatSettlementAmount(paymentSummary.unpaidAmount)}
                    </span>
                  </div>
                  {paymentSummary.isShortfallAccepted ? (
                    <div className="flex items-center justify-between gap-3">
                      <span className="shrink-0">已抹零金额</span>
                      <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                        {formatSettlementAmount(paymentSummary.acceptedShortfallAmount)}
                      </span>
                    </div>
                  ) : paymentSummary.pendingAmount > 0 ? (
                    <div className="flex items-center justify-between gap-3">
                      <span className="shrink-0">挂账零头</span>
                      <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                        {formatSettlementAmount(paymentSummary.pendingAmount)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-3">
                    <span className="shrink-0">收款笔数</span>
                    <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                      {paymentSummary.paymentRecordCount || 0} 笔
                    </span>
                  </div>
                </div>
                {availableAdvanceAmount > 0 ? (
                  <div className="no-print mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold">可用合同预收款</span>
                      <span className="whitespace-nowrap font-bold tabular-nums">
                        {formatSettlementAmount(availableAdvanceAmount)}
                      </span>
                    </div>
                    <div className="mt-2 text-xs leading-5 text-emerald-700">
                      来自合同阶段已入账且未关联结算单的定金/预收款。
                    </div>
                    {canApplyAdvance ? (
                      <Button
                        variant="outline"
                        onClick={() => void applyContractAdvance()}
                        disabled={applyingAdvance}
                        className="mt-3 h-9 w-full rounded-full border-emerald-300 bg-white text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                      >
                        {applyingAdvance ? "抵扣中..." : "一键抵扣到本结算单"}
                      </Button>
                    ) : (
                      <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-700">
                        可用预收款大于本单未收金额。第一版只支持整笔抵扣，请先拆分收款记录后再操作。
                      </div>
                    )}
                  </div>
                ) : null}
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
                    挂账零头。收到尾款前会继续显示为“部分收款”。
                  </div>
                ) : null}
                {order.recentPaymentRecords.length > 0 ? (
                  <div className="mt-4 rounded-[14px] border border-gray-200 md:rounded-2xl">
                    <div className="border-b border-gray-200 px-4 py-3 text-sm font-semibold text-gray-900">
                      最近收款记录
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
                  <div className="mt-4 rounded-[14px] border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-400 md:rounded-2xl">
                    暂无收款记录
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

          <div className="no-print mt-6 hidden border-t border-gray-200 pt-6 md:block">
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <section className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
                <div className="text-sm font-bold text-gray-900">编辑与收款</div>
                <div className="mt-3 flex flex-wrap gap-3">
                  {canSaveDraft ? (
                    <Button
                      onClick={() => void handleSave()}
                      disabled={saving || hasInvalidItemWeight || isLocked}
                      className="h-10 rounded-full bg-gray-900 px-5 text-sm font-semibold text-white hover:bg-black"
                    >
                      保存草稿
                    </Button>
                  ) : null}
                  <Button
                    variant="outline"
                    onClick={createPaymentRecord}
                    disabled={!canCreatePaymentRecord}
                    className="h-10 rounded-full px-5 text-sm font-semibold"
                  >
                    {canCreatePaymentRecord ? "新增收款" : "收款已完结"}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={openReceivable}
                    className="h-10 rounded-full px-5 text-sm font-semibold"
                  >
                    查看收款记录
                  </Button>
                </div>
              </section>

              <section className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
                <div className="text-sm font-bold text-gray-900">结算流转</div>
                <div className="mt-3 flex flex-wrap gap-3">
                  {canSubmitConfirmation ? (
                    <Button
                      onClick={() => void handleSave("PENDING_CONFIRMATION")}
                      disabled={saving || hasInvalidItemWeight || !validation.canConfirm}
                      className="h-10 rounded-full bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:bg-gray-300"
                    >
                      提交结算确认
                    </Button>
                  ) : null}
                  {canMarkSettled ? (
                    <Button
                      onClick={() => void handleSave("SETTLED")}
                      disabled={saving || hasInvalidItemWeight || !validation.canConfirm}
                      className="h-10 rounded-full bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:bg-gray-300"
                    >
                      标记结算完成
                    </Button>
                  ) : null}
                  {canArchive ? (
                    <Button
                      variant="outline"
                      onClick={() => void handleSave("ARCHIVED")}
                      disabled={saving}
                      className="h-10 rounded-full px-5 text-sm font-semibold"
                    >
                      归档
                    </Button>
                  ) : null}
                  {status === "ARCHIVED" ? (
                    <div className="rounded-2xl border border-gray-200 bg-white px-4 py-2.5 text-sm text-gray-500">
                      结算单已归档，仅支持查看和导出。
                    </div>
                  ) : null}
                </div>
              </section>
            </div>
          </div>

          <div className="no-print mt-5 rounded-[16px] border border-gray-200 bg-white p-3 md:hidden">
            <div className="mb-2 px-1 text-sm font-bold text-gray-950">结算操作</div>
            <div className="space-y-3">
              {canSaveDraft ? (
                <Button
                  onClick={() => void handleSave()}
                  disabled={saving || hasInvalidItemWeight || isLocked}
                  className="h-10 w-full rounded-full bg-gray-900 px-3 text-sm font-semibold text-white hover:bg-black"
                >
                  保存草稿
                </Button>
              ) : null}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  onClick={createPaymentRecord}
                  disabled={!canCreatePaymentRecord}
                  className="h-9 rounded-full px-3 text-xs font-semibold"
                >
                  {canCreatePaymentRecord ? "新增收款" : "收款已完结"}
                </Button>
                <Button
                  variant="outline"
                  onClick={openReceivable}
                  className="h-9 rounded-full px-3 text-xs font-semibold"
                >
                  收款记录
                </Button>
              </div>
              {canSubmitConfirmation || canMarkSettled || canArchive || status === "ARCHIVED" ? (
                <div className="grid grid-cols-1 gap-2">
                  {canSubmitConfirmation ? (
                    <Button
                      onClick={() => void handleSave("PENDING_CONFIRMATION")}
                      disabled={saving || hasInvalidItemWeight || !validation.canConfirm}
                      className="h-9 rounded-full bg-emerald-600 px-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:bg-gray-300"
                    >
                      提交确认
                    </Button>
                  ) : null}
                  {canMarkSettled ? (
                    <Button
                      onClick={() => void handleSave("SETTLED")}
                      disabled={saving || hasInvalidItemWeight || !validation.canConfirm}
                      className="h-9 rounded-full bg-blue-600 px-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-gray-300"
                    >
                      结算完成
                    </Button>
                  ) : null}
                  {canArchive ? (
                    <Button
                      variant="outline"
                      onClick={() => void handleSave("ARCHIVED")}
                      disabled={saving}
                      className="h-9 rounded-full px-2 text-xs font-semibold"
                    >
                      归档
                    </Button>
                  ) : null}
                  {status === "ARCHIVED" ? (
                    <div className="rounded-2xl border border-gray-200 bg-gray-50 px-3 py-2 text-center text-xs text-gray-500">
                      已归档，仅支持查看和导出
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
      <div className="no-print fixed inset-x-0 bottom-0 z-40 rounded-t-[16px] border border-gray-200 bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] md:hidden">
        <div className="grid grid-cols-4 items-start gap-1">
          <button
            type="button"
            onClick={handleCopy}
            disabled={copying}
            className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950 disabled:text-gray-400"
          >
            <Copy className="h-[22px] w-[22px]" />
            <span>{copying ? "复制中" : "复制"}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportPdf()}
            disabled={exporting || !validation.canExport}
            className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950 disabled:text-gray-400"
          >
            <FileDown className="h-[22px] w-[22px]" />
            <span>{exporting ? "导出中" : "PDF"}</span>
          </button>
          <button
            type="button"
            onClick={createPaymentRecord}
            disabled={!canCreatePaymentRecord}
            className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950 disabled:text-gray-400"
          >
            <Plus className="h-[22px] w-[22px]" />
            <span>{canCreatePaymentRecord ? "收款" : "已完结"}</span>
          </button>
          <button
            type="button"
            onClick={onBackToList}
            className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950"
          >
            <FileText className="h-[22px] w-[22px]" />
            <span>结算列表</span>
          </button>
        </div>
        <div className="mx-auto mt-3.5 h-1.5 w-32 rounded-full bg-black" />
      </div>
    </>
  );
}
