// src/app/(site)/favorites/delivery-orders/[id]/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  ChevronLeft,
  Copy,
  FileDown,
  FileText,
  Loader2,
  MoreHorizontal,
  Pencil,
  ReceiptText,
  Trash2,
} from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import DeliveryOrderEditor from "@/components/favorites/DeliveryOrderEditor";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import {
  buildDeliveryOrderQuantityText,
  buildDeliveryOrderCopyText,
  formatDeliveryOrderDateTime,
  formatShipmentLine,
  formatWeightTon,
} from "@/lib/delivery-order-format";
import type { DeliveryOrderDetail } from "@/types/delivery-order";
import type { SettlementOrderListRow } from "@/types/settlement-order";
import { applyChineseFont } from "@/utils/jspdf-chinese-font";

const HIDDEN_DELIVERY_REMARKS = new Set(["以实际过磅重量为准"]);

export default function DeliveryOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<DeliveryOrderDetail | null>(null);
  const [settlementRows, setSettlementRows] = useState<SettlementOrderListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [copying, setCopying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [creatingSettlement, setCreatingSettlement] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const hasDriverPhone = Boolean(String(order?.driverPhone || "").trim());
  const hasTruckPlate = Boolean(String(order?.truckPlate || "").trim());

  useEffect(() => {
    const loadOrder = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/delivery-orders/${params.id}`, { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/favorites");
          return;
        }
        if (res.status === 403) {
          toast.error("当前账号未开通留货清单");
          router.replace("/favorites");
          return;
        }

        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.order) {
          throw new Error(json?.msg || "加载失败");
        }

        setOrder(json.order as DeliveryOrderDetail);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "加载失败");
      } finally {
        setLoading(false);
      }
    };

    void loadOrder();
  }, [params.id, router]);

  useEffect(() => {
    if (!order?.id) return;
    setEditorOpen(false);
    const loadSettlementRef = async () => {
      try {
        const res = await fetch(`/api/settlement-orders?deliveryOrderId=${order.id}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = await res.json().catch(() => ({}));
        setSettlementRows(
          Array.isArray(json?.items) ? (json.items as SettlementOrderListRow[]) : []
        );
      } catch {
        setSettlementRows([]);
      }
    };
    void loadSettlementRef();
  }, [order?.id]);

  const settlementContractRefs = useMemo(() => {
    if (!order) return [];
    const refs = new Map<
      number,
      { contractId: number; contractNo: string; settlementId: number | null }
    >();
    order.items.forEach((item) => {
      const contractId = item.sourceContractId || order.contractOrderId || null;
      const contractNo = item.sourceContractNoSnapshot || order.contractNoSnapshot || null;
      if (!contractId || !contractNo) return;
      const existing = settlementRows.find((row) => row.contractId === contractId);
      if (!refs.has(contractId)) {
        refs.set(contractId, {
          contractId,
          contractNo,
          settlementId: existing?.id || null,
        });
      }
    });
    if (refs.size === 0 && order.contractOrderId && order.contractNoSnapshot) {
      const existing = settlementRows.find((row) => row.contractId === order.contractOrderId);
      return [
        {
          contractId: order.contractOrderId,
          contractNo: order.contractNoSnapshot,
          settlementId: existing?.id || null,
        },
      ];
    }
    return Array.from(refs.values());
  }, [order, settlementRows]);

  const handleCopy = async () => {
    if (!order || copying) return;
    try {
      setCopying(true);
      await navigator.clipboard.writeText(buildDeliveryOrderCopyText(order));
      toast.success("发货内容已复制");
    } catch {
      toast.error("复制失败");
    } finally {
      setCopying(false);
    }
  };

  const handleDelete = async () => {
    if (!order || deleting) return;
    if (!window.confirm("确认作废这张发货单吗？作废后会释放对应装车链路。")) return;

    try {
      setDeleting(true);
      const res = await fetch(`/api/delivery-orders/${order.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "作废发货失败");
      }

      toast.success("发货单已作废");
      router.push("/favorites/delivery-orders");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "作废发货失败");
    } finally {
      setDeleting(false);
    }
  };

  const handleExportPdf = async () => {
    if (!order || exporting) return;

    try {
      setExporting(true);
      const doc = new jsPDF({ unit: "mm", format: "a4" });
      await applyChineseFont(doc);
      doc.setFont("ArialUnicodeMS", "normal");

      const pageWidth = doc.internal.pageSize.getWidth();
      const sideMargin = 16;
      const contentWidth = pageWidth - sideMargin * 2;
      const topMargin = 12;
      const cardPadding = 6;
      const labelColor = [102, 122, 152] as const;
      const textColor = [43, 61, 91] as const;
      const borderColor = [225, 232, 242] as const;
      const darkHead = [35, 45, 66] as const;

      const drawSectionBox = (x: number, y: number, width: number, height: number) => {
        doc.setDrawColor(...borderColor);
        doc.setLineWidth(0.35);
        doc.rect(x, y, width, height, "S");
      };

      const drawInfoLine = (
        x: number,
        y: number,
        label: string,
        value: string,
        options?: {
          labelWidth?: number;
          valueWidth?: number;
          fontSize?: number;
        }
      ) => {
        const labelWidth = options?.labelWidth ?? 18;
        const valueWidth = options?.valueWidth ?? 50;
        const fontSize = options?.fontSize ?? 10;
        doc.setFontSize(fontSize);
        doc.setTextColor(...labelColor);
        doc.text(label, x, y);
        doc.setTextColor(...textColor);
        doc.text(doc.splitTextToSize(value || "—", valueWidth), x + labelWidth, y);
      };

      const headerY = topMargin;
      const headerHeight = 18;
      doc.setTextColor(...textColor);
      doc.setFontSize(18);
      doc.text("天津市钢信通发货单", pageWidth / 2, headerY + 8, { align: "center" });
      doc.setFontSize(11.5);
      doc.setTextColor(95, 119, 155);
      doc.text(`单号：${order.deliveryNo}`, pageWidth / 2, headerY + 15, { align: "center" });

      const dividerY = headerY + headerHeight + 5;
      doc.setDrawColor(226, 233, 243);
      doc.setLineWidth(0.45);
      doc.line(sideMargin, dividerY, pageWidth - sideMargin, dividerY);

      const infoCardY = dividerY + 4;
      const infoCardHeight = 37;
      drawSectionBox(sideMargin, infoCardY, contentWidth, infoCardHeight);

      const leftRows: Array<{ label: string; value: string }> = [
        { label: "发货单位：", value: "天津市钢信通" },
        { label: "客户名称：", value: order.customerNameSnapshot || "—" },
        { label: "收货人：", value: order.consigneeName || "—" },
        { label: "收货电话：", value: order.consigneePhone || "—" },
        { label: "收货地址：", value: String(order.consigneeAddress || "").trim() || "—" },
      ];
      const rightRows: Array<{ label: string; value: string }> = [
        { label: "发货时间：", value: formatDeliveryOrderDateTime(order.deliveryDate) },
        { label: "合同编号：", value: order.contractNoSnapshot || "—" },
        {
          label: "司机电话：",
          value: hasDriverPhone ? String(order.driverPhone || "").trim() : "—",
        },
        { label: "车号：", value: hasTruckPlate ? String(order.truckPlate || "").trim() : "—" },
      ];

      const leftInfoX = sideMargin + cardPadding;
      const rightInfoX = sideMargin + contentWidth / 2 + 4;
      const infoStartY = infoCardY + 7;
      const infoRowHeight = 6;
      const rowCount = Math.max(leftRows.length, rightRows.length);
      for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
        const leftRow = leftRows[rowIndex];
        const rightRow = rightRows[rowIndex];
        const y = infoStartY + rowIndex * infoRowHeight;
        if (leftRow) drawInfoLine(leftInfoX, y, leftRow.label, leftRow.value, { valueWidth: 62 });
        if (rightRow)
          drawInfoLine(rightInfoX, y, rightRow.label, rightRow.value, { valueWidth: 46 });
      }

      autoTable(doc, {
        startY: infoCardY + infoCardHeight + 4,
        theme: "grid",
        styles: {
          font: "ArialUnicodeMS",
          fontStyle: "normal",
          fontSize: 8.8,
          cellPadding: { top: 2.5, right: 2.2, bottom: 2.5, left: 2.2 },
          textColor: [44, 62, 92],
          lineColor: [206, 214, 226],
          lineWidth: 0.15,
          valign: "middle",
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
        head: [["No.", "产品名称", "规格", "数量", "重量（吨）"]],
        body: order.items.map((item, index) => [
          String(index + 1),
          item.productNameSnapshot || "—",
          item.specSnapshot || "—",
          buildDeliveryOrderQuantityText(item),
          item.lineWeightTon != null
            ? item.lineWeightTon.toLocaleString("zh-CN", { maximumFractionDigits: 3 })
            : "—",
        ]),
        columnStyles: {
          0: { cellWidth: 10, halign: "center" },
          1: { cellWidth: 30, halign: "left" },
          2: { cellWidth: 30, halign: "left" },
          3: { cellWidth: 78, halign: "left" },
          4: { cellWidth: 30, halign: "right" },
        },
      });

      let currentY =
        (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ||
        infoCardY + infoCardHeight + 44;
      currentY += 6;

      const noteTextRaw = String(order.remark || "").trim();
      const noteText = HIDDEN_DELIVERY_REMARKS.has(noteTextRaw) ? "" : noteTextRaw;
      const summaryLines = noteText
        ? doc.splitTextToSize(`备注：${noteText}`, contentWidth - cardPadding * 2)
        : [];
      const summaryHeight = 10 + summaryLines.length * 4.3 + 3;
      drawSectionBox(sideMargin, currentY, contentWidth, summaryHeight);

      doc.setFontSize(10.5);
      doc.setTextColor(...labelColor);
      doc.text(
        `总重量：${formatWeightTon(order.totalWeightTon)}`,
        sideMargin + cardPadding,
        currentY + 7
      );

      if (summaryLines.length > 0) {
        doc.setFontSize(9.5);
        doc.setTextColor(...textColor);
        doc.text(summaryLines, sideMargin + cardPadding, currentY + 12);
      }

      doc.save(`发货单-${order.deliveryNo}.pdf`);
    } catch (error) {
      console.error("导出发货单 PDF 失败:", error);
      toast.error("导出 PDF 失败");
    } finally {
      setExporting(false);
    }
  };

  const handleCreateSettlement = async (contractId?: number | null) => {
    if (!order || creatingSettlement) return;
    const existingSettlementId =
      contractId != null
        ? settlementRows.find((row) => row.contractId === contractId)?.id || null
        : settlementRows.length === 1
          ? settlementRows[0]?.id || null
          : null;
    if (existingSettlementId) {
      router.push(`/favorites/settlement-orders/${existingSettlementId}`);
      return;
    }
    try {
      setCreatingSettlement(true);
      const res = await fetch("/api/settlement-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deliveryOrderId: order.id, contractId: contractId || null }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order?.id) {
        throw new Error(json?.msg || "生成结算单失败");
      }
      toast.success("结算单已生成");
      setSettlementRows((prev) => {
        const next = prev.filter((row) => row.id !== Number(json.order.id));
        next.unshift(json.order as SettlementOrderListRow);
        return next;
      });
      router.push(`/favorites/settlement-orders/${json.order.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "生成结算单失败");
    } finally {
      setCreatingSettlement(false);
    }
  };

  const settlementActionLabel =
    settlementContractRefs.length > 1
      ? "按合同生成结算单"
      : settlementRows[0]?.id
        ? "查看结算单"
        : "生成结算单";

  return (
    <main className="min-h-screen bg-gray-50 pt-[60px] pb-28 md:pt-0 md:pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="fixed inset-x-0 top-0 z-[60] grid h-[60px] grid-cols-[40px_1fr_auto] items-center gap-2 border-b border-gray-200 bg-white px-4 md:hidden">
          <button
            type="button"
            onClick={() => router.push("/favorites/delivery-orders")}
            className="flex h-9 w-9 items-center justify-center rounded-full text-gray-950 active:bg-gray-100"
            aria-label="返回发货单列表"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className="min-w-0 truncate text-center text-xl font-bold tracking-tight text-gray-950">
            发货单详情
          </h1>
          <div className="flex items-center gap-1.5">
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
              {settlementRows[0]?.id ? "已结算" : "待结算"}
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
            <h1 className="text-3xl font-extrabold text-gray-900">发货单详情</h1>
            <Button
              variant="outline"
              onClick={() => router.push("/favorites/delivery-orders")}
              className="h-8 rounded-full px-3 text-xs font-semibold"
            >
              <ChevronLeft className="mr-1 h-3 w-3" />
              返回发货单列表
            </Button>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        {loading ? (
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载发货单...
          </div>
        ) : !order ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-4 py-16 text-center text-sm text-gray-400 shadow-sm">
            未找到该发货单。
          </div>
        ) : (
          <div className="space-y-5">
            <DocumentFlowSection docType="delivery" docId={order.id} />
            <div className="grid gap-4 md:hidden">
              <section className="rounded-[28px] border border-gray-200 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-[0.24em] text-gray-400">
                      Delivery Order
                    </div>
                    <div className="mt-2 text-2xl font-black tracking-tight text-gray-900">
                      {order.deliveryNo}
                    </div>
                    <div className="mt-1 text-sm font-semibold text-gray-500">
                      {order.customerNameSnapshot || "未填写客户"}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-amber-50 px-3 py-2 text-right">
                    <div className="text-[11px] font-medium text-amber-600">总重量</div>
                    <div className="mt-1 text-lg font-black text-amber-700">
                      {formatWeightTon(order.totalWeightTon)}
                    </div>
                  </div>
                </div>

                <Button
                  variant="outline"
                  onClick={() => setEditorOpen((prev) => !prev)}
                  className="mt-4 h-10 w-full rounded-2xl text-sm font-semibold"
                >
                  <Pencil className="mr-1.5 h-4 w-4" />
                  {editorOpen ? "收起编辑" : "编辑信息"}
                </Button>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-[11px] text-gray-500">合同编号</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">
                      {order.contractNoSnapshot || "—"}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-[11px] text-gray-500">发货时间</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">
                      {formatDeliveryOrderDateTime(order.deliveryDate)}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-[11px] text-gray-500">收货人</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">
                      {order.consigneeName}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-[11px] text-gray-500">联系电话</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">
                      {order.consigneePhone}
                    </div>
                  </div>
                </div>
              </section>

              {editorOpen ? (
                <DeliveryOrderEditor
                  order={order}
                  onSaved={setOrder}
                  defaultEditing
                  onClose={() => setEditorOpen(false)}
                />
              ) : null}

              <section className="hidden rounded-[28px] border border-gray-200 bg-white p-4 shadow-sm">
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    onClick={handleCopy}
                    disabled={copying}
                    className="h-11 rounded-2xl bg-gray-900 text-sm font-semibold text-white hover:bg-black disabled:bg-gray-300"
                  >
                    <Copy className="mr-1.5 h-4 w-4" />
                    {copying ? "复制中..." : "复制内容"}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleExportPdf}
                    disabled={exporting}
                    className="h-11 rounded-2xl text-sm font-semibold"
                  >
                    <FileDown className="mr-1.5 h-4 w-4" />
                    {exporting ? "导出中..." : "导出 PDF"}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      settlementContractRefs.length === 1
                        ? void handleCreateSettlement(settlementContractRefs[0]?.contractId)
                        : undefined
                    }
                    disabled={creatingSettlement || settlementContractRefs.length > 1}
                    className="col-span-2 h-11 rounded-2xl text-sm font-semibold"
                  >
                    {creatingSettlement ? "处理中..." : settlementActionLabel}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => router.push("/favorites/delivery-orders")}
                    className="h-11 rounded-2xl text-sm font-semibold"
                  >
                    发货列表
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleDelete}
                    disabled={deleting}
                    className="h-11 rounded-2xl border-red-200 text-sm font-semibold text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="mr-1.5 h-4 w-4" />
                    {deleting ? "作废中..." : "作废发货"}
                  </Button>
                </div>
              </section>

              {settlementContractRefs.length > 1 ? (
                <section className="rounded-[28px] border border-gray-200 bg-white p-5 shadow-sm">
                  <div className="text-base font-bold text-gray-900">按合同生成结算单</div>
                  <div className="mt-1 text-sm text-gray-500">
                    同车同发货单可以并车，但结算仍按合同分别生成。
                  </div>
                  <div className="mt-4 space-y-3">
                    {settlementContractRefs.map((ref) => (
                      <div
                        key={ref.contractId}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-gray-200 px-4 py-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-gray-900">
                            {ref.contractNo}
                          </div>
                          <div className="mt-1 text-xs text-gray-500">
                            {ref.settlementId
                              ? `已生成结算单 #${ref.settlementId}`
                              : "未生成结算单"}
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          onClick={() => void handleCreateSettlement(ref.contractId)}
                          disabled={creatingSettlement}
                          className="rounded-full text-sm font-semibold"
                        >
                          {ref.settlementId ? "查看结算单" : "生成结算单"}
                        </Button>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {!editorOpen ? (
                <section className="rounded-[28px] border border-gray-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-base font-bold text-gray-900">发货明细</div>
                      <div className="mt-1 text-sm text-gray-500">按手机端阅读顺序整理。</div>
                    </div>
                    <div className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">
                      {order.items.length} 项
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    {order.items.map((item, index) => (
                      <article
                        key={item.id}
                        className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
                      >
                        <div className="flex items-start justify-between gap-3 bg-slate-50 px-4 py-3">
                          <div className="min-w-0">
                            <div className="break-words text-sm font-bold leading-6 text-slate-900">
                              {index + 1}. {item.productNameSnapshot}
                            </div>
                            <div className="mt-1 break-words text-xs leading-5 text-slate-500">
                              规格：{item.specSnapshot || "—"}
                            </div>
                          </div>
                          <div className="shrink-0 rounded-xl bg-white px-3 py-2 text-right shadow-sm">
                            <div className="text-[11px] font-medium text-slate-400">重量</div>
                            <div className="mt-1 whitespace-nowrap text-base font-black leading-none text-slate-950">
                              {formatWeightTon(item.lineWeightTon)}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 border-t border-slate-100">
                          <div className="px-4 py-3">
                            <div className="text-[11px] font-medium text-slate-500">发货数量</div>
                            <div className="mt-2 break-words text-right text-sm font-semibold leading-5 text-slate-950">
                              {formatShipmentLine({
                                measurementMode: item.measurementMode,
                                productType: item.productType,
                                productName: item.productNameSnapshot,
                                packCountPerUnit: item.packCountPerUnit,
                                quantityPiece: item.quantityPiece,
                                quantityCase: item.quantityCase,
                                quantityTon: item.quantityTon,
                                lineWeightTon: item.lineWeightTon,
                                showTotalPiece: true,
                              })}
                            </div>
                          </div>
                          <div className="px-4 py-3">
                            <div className="text-[11px] font-medium text-slate-500">明细重量</div>
                            <div className="mt-2 text-right text-sm font-semibold leading-5 text-slate-950">
                              {formatWeightTon(item.lineWeightTon)}
                            </div>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>

            <div className="hidden rounded-3xl border border-gray-200 bg-white p-5 shadow-sm md:block">
              <div className="flex flex-wrap gap-3">
                <Button
                  onClick={handleCopy}
                  disabled={copying}
                  className="h-9 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black disabled:bg-gray-300"
                >
                  <Copy className="mr-1.5 h-4 w-4" />
                  {copying ? "复制中..." : "复制内容"}
                </Button>
                <Button
                  variant="outline"
                  onClick={handleExportPdf}
                  disabled={exporting}
                  className="h-9 rounded-full px-4 text-sm font-semibold"
                >
                  <FileDown className="mr-1.5 h-4 w-4" />
                  {exporting ? "导出中..." : "导出 PDF"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    settlementContractRefs.length === 1
                      ? void handleCreateSettlement(settlementContractRefs[0]?.contractId)
                      : undefined
                  }
                  disabled={creatingSettlement || settlementContractRefs.length > 1}
                  className="h-9 rounded-full px-4 text-sm font-semibold"
                >
                  {creatingSettlement ? "处理中..." : settlementActionLabel}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setEditorOpen((prev) => !prev)}
                  className="h-9 rounded-full px-4 text-sm font-semibold"
                >
                  <Pencil className="mr-1.5 h-4 w-4" />
                  {editorOpen ? "收起编辑" : "编辑信息"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => router.push("/favorites/delivery-orders")}
                  className="h-9 rounded-full px-4 text-sm font-semibold"
                >
                  发货列表
                </Button>
                <Button
                  variant="outline"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="h-9 rounded-full border-red-200 px-4 text-sm font-semibold text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="mr-1.5 h-4 w-4" />
                  {deleting ? "作废中..." : "作废发货"}
                </Button>
              </div>

              {settlementContractRefs.length > 1 ? (
                <div className="mt-5 rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
                  <div className="text-sm font-semibold text-gray-900">按合同生成结算单</div>
                  <div className="mt-1 text-xs text-gray-500">
                    发货合车，但结算仍分别挂到各自合同。
                  </div>
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    {settlementContractRefs.map((ref) => (
                      <div
                        key={`desktop-settlement-${ref.contractId}`}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-gray-900">
                            {ref.contractNo}
                          </div>
                          <div className="mt-1 text-xs text-gray-500">
                            {ref.settlementId
                              ? `已生成结算单 #${ref.settlementId}`
                              : "未生成结算单"}
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          onClick={() => void handleCreateSettlement(ref.contractId)}
                          disabled={creatingSettlement}
                          className="rounded-full text-sm font-semibold"
                        >
                          {ref.settlementId ? "查看结算单" : "生成结算单"}
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="mt-5 border-t border-gray-100 pt-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-2xl font-bold text-gray-900">天津市钢信通发货单</div>
                    <div className="mt-2 text-lg font-semibold text-gray-700">
                      单号：{order.deliveryNo}
                    </div>
                  </div>
                  <div className="rounded-full bg-gray-100 px-4 py-2 text-sm font-semibold text-gray-700">
                    合同号：{order.contractNoSnapshot || "未关联合同"}
                  </div>
                </div>

                <div className="mt-5 rounded-2xl border border-gray-200 bg-gray-50/60 px-5 py-4">
                  <div className="grid grid-cols-4 gap-x-8 gap-y-4">
                    <div>
                      <div className="text-xs font-medium tracking-wide text-gray-500">
                        发货单位
                      </div>
                      <div className="mt-1 text-sm font-semibold text-gray-900">天津市钢信通</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium tracking-wide text-gray-500">
                        发货时间
                      </div>
                      <div className="mt-1 text-sm font-semibold text-gray-900">
                        {formatDeliveryOrderDateTime(order.deliveryDate)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium tracking-wide text-gray-500">收货人</div>
                      <div className="mt-1 text-sm font-semibold text-gray-900">
                        {order.consigneeName}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium tracking-wide text-gray-500">
                        收货电话
                      </div>
                      <div className="mt-1 text-sm font-semibold text-gray-900">
                        {order.consigneePhone}
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 border-t border-gray-200 pt-3">
                    <div className="grid grid-cols-4 gap-x-6 gap-y-2 text-xs text-gray-500">
                      <div>
                        <div className="text-[11px] tracking-wide text-gray-400">客户名称</div>
                        <div className="mt-1 text-xs text-gray-600">
                          {order.customerNameSnapshot || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] tracking-wide text-gray-400">收货地址</div>
                        <div className="mt-1 text-xs text-gray-600">
                          {String(order.consigneeAddress || "").trim() || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] tracking-wide text-gray-400">车号</div>
                        <div className="mt-1 text-xs text-gray-600">{order.truckPlate || "—"}</div>
                      </div>
                      <div>
                        <div className="text-[11px] tracking-wide text-gray-400">司机电话</div>
                        <div className="mt-1 text-xs text-gray-600">{order.driverPhone || "—"}</div>
                      </div>
                    </div>
                  </div>
                </div>

                {!editorOpen ? (
                  <>
                    <div className="mt-5">
                      <div className="mb-3 flex items-center justify-between">
                        <div className="text-sm font-semibold text-gray-900">发货明细</div>
                        <div className="text-xs text-gray-400">{order.items.length} 项</div>
                      </div>
                      <div className="overflow-hidden rounded-2xl border border-gray-200">
                        <div className="grid grid-cols-[56px_1.5fr_1fr_160px_120px] bg-gray-100 px-4 py-3 text-sm font-semibold text-gray-700">
                          <div className="text-center">行号</div>
                          <div>品名</div>
                          <div>规格</div>
                          <div>发货数量</div>
                          <div className="text-right">重量</div>
                        </div>
                        {order.items.map((item, index) => (
                          <div
                            key={item.id}
                            className="grid grid-cols-[56px_1.5fr_1fr_160px_120px] items-start border-t border-gray-100 px-4 py-4 text-sm text-gray-700 transition-colors hover:bg-gray-50/80"
                          >
                            <div className="text-center text-sm font-medium text-gray-500">
                              {index + 1}
                            </div>
                            <div>
                              <div className="font-semibold text-gray-900">
                                {item.productNameSnapshot}
                              </div>
                            </div>
                            <div>{item.specSnapshot || "—"}</div>
                            <div className="text-gray-600">
                              {buildDeliveryOrderQuantityText(item)}
                            </div>
                            <div className="text-right font-semibold text-gray-900">
                              {formatWeightTon(item.lineWeightTon)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-5 rounded-2xl border border-gray-200 bg-gray-50/70 px-5 py-4">
                      <div className="flex items-end justify-between">
                        <div className="text-sm text-gray-500">
                          {String(order.remark || "").trim() &&
                          !HIDDEN_DELIVERY_REMARKS.has(String(order.remark || "").trim())
                            ? `备注：${String(order.remark || "").trim()}`
                            : "汇总口径以发货明细重量为准"}
                        </div>
                        <div className="rounded-2xl bg-white px-4 py-3 text-right shadow-sm">
                          <div className="text-xs font-medium tracking-wide text-gray-400">
                            总重量
                          </div>
                          <div className="mt-1 text-xl font-bold text-gray-900">
                            {formatWeightTon(order.totalWeightTon)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                ) : null}
              </div>
            </div>

            {editorOpen ? (
              <div className="hidden md:block">
                <DeliveryOrderEditor
                  order={order}
                  onSaved={setOrder}
                  defaultEditing
                  onClose={() => setEditorOpen(false)}
                />
              </div>
            ) : null}
          </div>
        )}
      </div>
      {order ? (
        <div className="fixed inset-x-0 bottom-0 z-40 rounded-t-[16px] border border-gray-200 bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] md:hidden">
          <div className="grid grid-cols-5 items-start gap-1">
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
              onClick={handleExportPdf}
              disabled={exporting}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950 disabled:text-gray-400"
            >
              <FileDown className="h-[22px] w-[22px]" />
              <span>{exporting ? "导出中" : "PDF"}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                settlementContractRefs.length === 1
                  ? void handleCreateSettlement(settlementContractRefs[0]?.contractId)
                  : undefined
              }
              disabled={creatingSettlement || settlementContractRefs.length > 1}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950 disabled:text-gray-400"
            >
              <ReceiptText className="h-[22px] w-[22px]" />
              <span>{creatingSettlement ? "处理中" : "结算"}</span>
            </button>
            <button
              type="button"
              onClick={() => router.push("/favorites/delivery-orders")}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950"
            >
              <FileText className="h-[22px] w-[22px]" />
              <span>发货列表</span>
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-red-600 disabled:text-red-300"
            >
              <Trash2 className="h-[22px] w-[22px]" />
              <span>{deleting ? "作废中" : "作废"}</span>
            </button>
          </div>
          <div className="mx-auto mt-3.5 h-1.5 w-32 rounded-full bg-black" />
        </div>
      ) : null}
    </main>
  );
}
