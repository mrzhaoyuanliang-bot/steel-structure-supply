// src/app/(site)/favorites/delivery-orders/[id]/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { ChevronLeft, Copy, FileDown, Loader2, Trash2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import DeliveryOrderEditor from "@/components/favorites/DeliveryOrderEditor";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import {
  buildDeliveryOrderDetailedQuantityText,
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
  const hasDriverName = Boolean(String(order?.driverName || "").trim());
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
      let currentY = 18;

      const drawField = (label: string, value: string, x: number, y: number) => {
        doc.setFontSize(10);
        doc.setTextColor(107, 114, 128);
        doc.text(label, x, y);
        doc.setTextColor(17, 24, 39);
        doc.text(value || "—", x + 22, y);
      };

      doc.setFontSize(18);
      doc.setTextColor(17, 24, 39);
      doc.text("天津市钢信通发货单", pageWidth / 2, currentY, { align: "center" });
      currentY += 10;

      doc.setFontSize(11);
      doc.text(`单号：${order.deliveryNo}`, 14, currentY);
      currentY += 10;

      drawField("发货单位", "天津市钢信通", 14, currentY);
      drawField("发货时间", formatDeliveryOrderDateTime(order.deliveryDate), 108, currentY);
      currentY += 8;
      drawField("客户名称", order.customerNameSnapshot || "—", 14, currentY);
      drawField("合同编号", order.contractNoSnapshot || "—", 108, currentY);
      currentY += 8;
      drawField("收货人", order.consigneeName || "—", 14, currentY);
      if (hasDriverName) {
        drawField("司机/车队", String(order.driverName || "").trim(), 108, currentY);
      } else if (hasDriverPhone) {
        drawField("司机电话", order.driverPhone || "—", 108, currentY);
      } else if (hasTruckPlate) {
        drawField("车号", order.truckPlate || "—", 108, currentY);
      }
      currentY += 8;
      drawField("收货电话", order.consigneePhone || "—", 14, currentY);
      if (hasDriverName && hasDriverPhone) {
        drawField("司机电话", order.driverPhone || "—", 108, currentY);
      } else if ((hasDriverName || hasDriverPhone) && hasTruckPlate) {
        drawField("车号", order.truckPlate || "—", 108, currentY);
      }
      currentY += 8;
      drawField("收货地址", String(order.consigneeAddress || "").trim() || "—", 14, currentY);
      if (hasDriverName && hasDriverPhone && hasTruckPlate) {
        drawField("车号", order.truckPlate || "—", 108, currentY);
      }
      currentY += 8;
      currentY += 2;

      autoTable(doc, {
        startY: currentY,
        theme: "grid",
        styles: {
          font: "ArialUnicodeMS",
          fontStyle: "normal",
          fontSize: 9.5,
          textColor: [55, 65, 81],
          lineColor: [229, 231, 235],
          lineWidth: 0.1,
          cellPadding: 3,
          valign: "middle",
        },
        headStyles: {
          fillColor: [31, 41, 55],
          textColor: [255, 255, 255],
          font: "ArialUnicodeMS",
          fontStyle: "normal",
        },
        margin: { left: 14, right: 14 },
        head: [["No.", "产品名称", "规格", "数量", "重量（吨）"]],
        body: order.items.map((item, index) => [
          String(index + 1),
          item.productNameSnapshot || "—",
          item.specSnapshot || "—",
          buildDeliveryOrderDetailedQuantityText(item),
          item.lineWeightTon != null
            ? item.lineWeightTon.toLocaleString("zh-CN", { maximumFractionDigits: 3 })
            : "—",
        ]),
        columnStyles: {
          0: { cellWidth: 14, halign: "center" },
          1: { cellWidth: 36 },
          2: { cellWidth: 34 },
          3: { cellWidth: 76 },
          4: { cellWidth: 24, halign: "right" },
        },
      });

      currentY =
        (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ||
        currentY + 40;
      currentY += 8;
      doc.setFontSize(10.5);
      doc.setTextColor(17, 24, 39);
      doc.text(`总重量：${formatWeightTon(order.totalWeightTon)}`, 14, currentY);

      const noteTextRaw = String(order.remark || "").trim();
      const noteText = HIDDEN_DELIVERY_REMARKS.has(noteTextRaw) ? "" : noteTextRaw;
      if (noteText) {
        currentY += 10;
        doc.setFontSize(9.5);
        doc.setTextColor(107, 114, 128);
        const noteLines = doc.splitTextToSize(`备注：${noteText}`, 176);
        doc.text(noteLines, 14, currentY);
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
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="md:hidden">
            <div className="rounded-[28px] border border-gray-100 bg-gradient-to-b from-white to-gray-50/80 px-5 py-6 shadow-sm">
              <div className="text-center">
                <h1 className="text-[30px] font-extrabold tracking-tight text-gray-900">
                  发货单详情
                </h1>
                <p className="mt-2 text-sm text-gray-500">
                  面向手机端整理发货信息、单据动作和结算入口。
                </p>
              </div>
              <div className="mt-5 flex justify-center">
                <Button
                  variant="outline"
                  onClick={() => router.push("/favorites/delivery-orders")}
                  className="h-11 rounded-full px-5 text-base font-semibold shadow-sm"
                >
                  <ChevronLeft className="mr-1.5 h-4 w-4" />
                  返回发货单列表
                </Button>
              </div>
            </div>
          </div>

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

              <section className="rounded-[28px] border border-gray-200 bg-white p-4 shadow-sm">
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
                    <div
                      key={item.id}
                      className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-4"
                    >
                      <div className="text-base font-semibold text-gray-900">
                        {index + 1}. {item.productNameSnapshot}
                      </div>
                      <div className="mt-1 text-sm text-gray-600">
                        规格：{item.specSnapshot || "—"}
                      </div>
                      <div className="mt-3 text-sm text-gray-700">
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
                  ))}
                </div>
              </section>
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
                          {buildDeliveryOrderDetailedQuantityText(item)}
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
                      <div className="text-xs font-medium tracking-wide text-gray-400">总重量</div>
                      <div className="mt-1 text-xl font-bold text-gray-900">
                        {formatWeightTon(order.totalWeightTon)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <DeliveryOrderEditor order={order} onSaved={setOrder} />
          </div>
        )}
      </div>
    </main>
  );
}
