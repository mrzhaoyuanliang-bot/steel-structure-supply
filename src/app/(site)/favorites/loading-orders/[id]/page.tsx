// src/app/(site)/favorites/loading-orders/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import {
  ChevronLeft,
  Copy,
  Download,
  FileText,
  Loader2,
  MoreHorizontal,
  Pencil,
  Trash2,
  Truck,
} from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import LoadingOrderEditor from "@/components/favorites/LoadingOrderEditor";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import {
  buildLoadingOrderCopyText,
  buildLoadingOrderFactoryLine,
  buildLoadingOrderQuantityText,
  buildLoadingOrderWeightText,
  formatLoadingOrderDateTime,
  resolveLoadingOrderPackCountText,
} from "@/lib/loading-order-format";
import { resolveCaseQuantityUnit } from "@/lib/delivery-order-format";
import type { LoadingOrderDetail, LoadingOrderListRow } from "@/types/loading-order";
import { applyChineseFont } from "@/utils/jspdf-chinese-font";

function formatPdfLoadingReservedQuantity(item: LoadingOrderDetail["items"][number]) {
  const caseUnit = resolveCaseQuantityUnit(item);
  if (item.reservedQuantityPiece != null && item.reservedQuantityPiece > 0) {
    return `留${item.reservedQuantityPiece.toLocaleString("zh-CN", {
      maximumFractionDigits: 0,
    })}支`;
  }
  if (item.reservedQuantityTon != null && item.reservedQuantityTon > 0) {
    return `留${item.reservedQuantityTon.toLocaleString("zh-CN", {
      maximumFractionDigits: 3,
    })}吨`;
  }
  if (item.reservedQuantityCase != null && item.reservedQuantityCase > 0) {
    return `留${item.reservedQuantityCase.toLocaleString("zh-CN", {
      maximumFractionDigits: 3,
    })}${caseUnit}`;
  }
  return "—";
}

function formatPdfLoadingActualWeight(item: LoadingOrderDetail["items"][number]) {
  if (item.lineWeightTon == null || item.lineWeightTon <= 0) return "—";
  return `重量${item.lineWeightTon.toLocaleString("zh-CN", {
    maximumFractionDigits: 3,
  })}吨`;
}

export default function LoadingOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<LoadingOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [copying, setCopying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [creatingPurchaseOrder, setCreatingPurchaseOrder] = useState(false);
  const [deliveryPickerOpen, setDeliveryPickerOpen] = useState(false);
  const [purchasePickerOpen, setPurchasePickerOpen] = useState(false);
  const [selectedDeliveryItemIds, setSelectedDeliveryItemIds] = useState<number[]>([]);
  const [selectedPurchaseItemIds, setSelectedPurchaseItemIds] = useState<number[]>([]);
  const [relatedOrders, setRelatedOrders] = useState<LoadingOrderListRow[]>([]);
  const [loadingRelatedOrders, setLoadingRelatedOrders] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);

  const sourceLabel = order
    ? order.holdOrderId
      ? `#${order.holdOrderId}`
      : order.items.some((item) => item.sourceInventoryId != null)
        ? "库存来源"
        : "合同直达"
    : "—";
  const pendingPurchaseItems = order
    ? order.items.filter((item) => item.generatedPurchaseOrderId == null)
    : [];
  const hasPendingPurchaseItems = pendingPurchaseItems.length > 0;

  useEffect(() => {
    const loadOrder = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/loading-orders/${params.id}`, { cache: "no-store" });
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

        setOrder(json.order as LoadingOrderDetail);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "加载失败");
      } finally {
        setLoading(false);
      }
    };

    void loadOrder();
  }, [params.id, router]);

  useEffect(() => {
    if (!order) return;
    setEditorOpen(false);
    setSelectedDeliveryItemIds(order.items.map((item) => item.id));
    setSelectedPurchaseItemIds(
      order.items.filter((item) => item.generatedPurchaseOrderId == null).map((item) => item.id)
    );
  }, [order]);

  useEffect(() => {
    if (!order?.contractOrderId) {
      setRelatedOrders([]);
      return;
    }

    let alive = true;
    const loadRelatedOrders = async () => {
      try {
        setLoadingRelatedOrders(true);
        const query = new URLSearchParams({ contractId: String(order.contractOrderId) });
        const res = await fetch(`/api/loading-orders?${query.toString()}`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok || json?.ok === false || !Array.isArray(json?.items)) {
          throw new Error(json?.msg || "加载合同装车单失败");
        }
        setRelatedOrders(json.items as LoadingOrderListRow[]);
      } catch (error) {
        if (!alive) return;
        setRelatedOrders([]);
        toast.error(error instanceof Error ? error.message : "加载合同装车单失败");
      } finally {
        if (alive) setLoadingRelatedOrders(false);
      }
    };

    void loadRelatedOrders();
    return () => {
      alive = false;
    };
  }, [order?.contractOrderId]);

  const handleCopy = async () => {
    if (!order || copying) return;
    try {
      setCopying(true);
      await navigator.clipboard.writeText(buildLoadingOrderCopyText(order));
      toast.success("装车内容已复制");
    } catch {
      toast.error("复制失败");
    } finally {
      setCopying(false);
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
        const labelWidth = options?.labelWidth ?? 16;
        const valueWidth = options?.valueWidth ?? 52;
        const fontSize = options?.fontSize ?? 9.7;
        doc.setFontSize(fontSize);
        doc.setTextColor(...labelColor);
        doc.text(label, x, y);
        doc.setTextColor(...textColor);
        doc.text(doc.splitTextToSize(value, valueWidth), x + labelWidth, y);
      };

      const headerY = topMargin;
      doc.setTextColor(...textColor);
      doc.setFontSize(16.5);
      doc.text("天津市钢信通商贸有限公司", pageWidth / 2, headerY + 4.5, { align: "center" });
      doc.setFontSize(8.2);
      doc.setTextColor(107, 127, 158);
      doc.text("Tianjin Steel Xintong Trading Co., Ltd.", pageWidth / 2, headerY + 8.5, {
        align: "center",
      });
      doc.setFontSize(13.5);
      doc.setTextColor(30, 41, 59);
      doc.text("装车单", pageWidth / 2, headerY + 13.5, { align: "center" });
      doc.setFontSize(10);
      doc.setTextColor(95, 119, 155);
      doc.text(`单号：${order.id}`, pageWidth / 2, headerY + 18, { align: "center" });

      const dividerY = headerY + 23;
      doc.setDrawColor(226, 233, 243);
      doc.setLineWidth(0.45);
      doc.line(sideMargin, dividerY, pageWidth - sideMargin, dividerY);

      const infoY = dividerY + 4;
      const infoHeight = 31.5;
      const leftX = sideMargin + cardPadding;
      const rightX = sideMargin + contentWidth / 2 + 8;
      const infoRowHeight = 5.2;
      const leftWidth = 54;
      const rightWidth = 48;
      drawSectionBox(sideMargin, infoY, contentWidth, infoHeight);

      drawInfoLine(leftX, infoY + 6, "合同号：", order.contractNoSnapshot || "—", {
        valueWidth: leftWidth,
      });
      drawInfoLine(rightX, infoY + 6, "需方：", order.buyerNameSnapshot || "—", {
        valueWidth: rightWidth,
      });
      drawInfoLine(leftX, infoY + 6 + infoRowHeight, "装货厂家：", order.factoryName || "—", {
        valueWidth: leftWidth,
      });
      drawInfoLine(rightX, infoY + 6 + infoRowHeight, "公司名称：", order.companyName || "—", {
        valueWidth: rightWidth,
      });
      drawInfoLine(leftX, infoY + 6 + infoRowHeight * 2, "提货人：", order.pickupPerson || "—", {
        valueWidth: leftWidth,
      });
      drawInfoLine(rightX, infoY + 6 + infoRowHeight * 2, "车号：", order.truckPlate || "—", {
        valueWidth: rightWidth,
      });
      drawInfoLine(
        leftX,
        infoY + 6 + infoRowHeight * 3,
        "来源清单：",
        order.listNameSnapshot || "—",
        { valueWidth: leftWidth }
      );
      drawInfoLine(rightX, infoY + 6 + infoRowHeight * 3, "来源留货单：", sourceLabel, {
        labelWidth: 20,
        valueWidth: 34,
      });
      drawInfoLine(
        leftX,
        infoY + 6 + infoRowHeight * 4,
        "生成时间：",
        formatLoadingOrderDateTime(order.createdAt),
        { valueWidth: leftWidth }
      );

      autoTable(doc, {
        startY: infoY + infoHeight + 4,
        head: [["No.", "商品", "规格", "件支信息", "留货数量", "装车重量"]],
        body: order.items.map((item, index) => [
          String(index + 1),
          item.productNameSnapshot,
          item.specSnapshot || "—",
          resolveLoadingOrderPackCountText(item) || "—",
          formatPdfLoadingReservedQuantity(item),
          formatPdfLoadingActualWeight(item),
        ]),
        styles: {
          font: "ArialUnicodeMS",
          fontStyle: "normal",
          fontSize: 8.8,
          cellPadding: { top: 2.2, right: 2.2, bottom: 2.2, left: 2.2 },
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
          fontSize: 8.4,
          cellPadding: { top: 1.6, right: 2.2, bottom: 1.6, left: 2.2 },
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
          1: { cellWidth: 31, halign: "left" },
          2: { cellWidth: 29, halign: "left" },
          3: { cellWidth: 37, halign: "left" },
          4: { cellWidth: 30, halign: "left" },
          5: { cellWidth: 41, halign: "left" },
        },
      });

      const endY =
        (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 72;

      const summaryY = ensureSpace(endY + 10, 22);
      drawSectionBox(sideMargin, summaryY, contentWidth, 22);
      doc.setFontSize(10.5);
      doc.setTextColor(...labelColor);
      doc.text(`共${order.itemCount}项`, sideMargin + cardPadding, summaryY + 7);
      doc.text(
        `总重量：${order.totalWeightTon?.toLocaleString("zh-CN", { maximumFractionDigits: 3 }) || "—"}吨`,
        sideMargin + cardPadding,
        summaryY + 13
      );
      doc.text(
        buildLoadingOrderFactoryLine(order.factoryName),
        sideMargin + cardPadding,
        summaryY + 19
      );
      doc.save(`装车单-${order.factoryName}-${order.id}.pdf`);
    } catch (error) {
      console.error("导出装车单失败:", error);
      toast.error("导出 PDF 失败");
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async () => {
    if (!order || deleting) return;
    if (!window.confirm("确认撤销这张装车单吗？撤销后会回补已占用库存。")) return;

    try {
      setDeleting(true);
      const res = await fetch(`/api/loading-orders/${order.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "撤销装车失败");
      }

      toast.success("装车已撤销，库存已回补");
      router.push(
        order.holdOrderId
          ? `/favorites/hold-orders/${order.holdOrderId}`
          : "/favorites/loading-orders"
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "撤销装车失败");
    } finally {
      setDeleting(false);
    }
  };

  const handleCreatePurchaseOrder = async () => {
    if (!order || creatingPurchaseOrder) return;
    if (selectedPurchaseItemIds.length === 0) {
      toast.error("请先勾选未生成进货单的商品");
      return;
    }
    try {
      setCreatingPurchaseOrder(true);
      const res = await fetch(`/api/loading-orders/${order.id}/create-purchase-order`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemIds: selectedPurchaseItemIds }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order?.id) {
        throw new Error(json?.msg || "生成进货单失败");
      }
      toast.success("进货单已生成");
      setPurchasePickerOpen(false);
      router.push(`/favorites/purchase-orders/${json.order.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "生成进货单失败");
    } finally {
      setCreatingPurchaseOrder(false);
    }
  };

  const formatWeight = (value: number | null, suffix: string) => {
    if (value == null || value <= 0) return "—";
    return `${value.toLocaleString("zh-CN", { maximumFractionDigits: 3 })}${suffix}`;
  };

  const toggleDeliveryItem = (itemId: number) => {
    setSelectedDeliveryItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const togglePurchaseItem = (itemId: number) => {
    if (!order) return;
    const item = order.items.find((row) => row.id === itemId);
    if (item?.generatedPurchaseOrderId != null) return;
    setSelectedPurchaseItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const handleOpenDeliveryPicker = () => {
    if (!order) return;
    setSelectedDeliveryItemIds(order.items.map((item) => item.id));
    setDeliveryPickerOpen(true);
  };

  const handleOpenPurchasePicker = () => {
    if (!order) return;
    if (!hasPendingPurchaseItems) {
      toast("当前装车商品已全部生成进货单");
      return;
    }
    setSelectedPurchaseItemIds(pendingPurchaseItems.map((item) => item.id));
    setPurchasePickerOpen(true);
  };

  const handleGoCreateDelivery = () => {
    if (!order) return;
    if (selectedDeliveryItemIds.length === 0) {
      toast.error("请先勾选要生成发货单的商品");
      return;
    }
    const selectedContractIds = Array.from(
      new Set(
        order.items
          .filter((item) => selectedDeliveryItemIds.includes(item.id))
          .map((item) => Number(item.sourceContractId || 0))
          .filter((id) => Number.isInteger(id) && id > 0)
      )
    );
    if (selectedContractIds.length > 1) {
      toast.error("严格单合同发货：请按合同分别勾选后生成发货单");
      return;
    }
    const selectedParam = selectedDeliveryItemIds.join(",");
    setDeliveryPickerOpen(false);
    router.push(
      `/favorites/delivery-orders/create?loadingOrderIds=${order.id}&selectedItemIds=${selectedParam}`
    );
  };

  const purchaseGroups = order
    ? Array.from(
        order.items.reduce((map, item) => {
          const key = item.sourceSupplierNameSnapshot || "未识别供应商";
          const current = map.get(key) || [];
          current.push(item);
          map.set(key, current);
          return map;
        }, new Map<string, typeof order.items>())
      )
    : [];

  return (
    <main className="-mt-[68px] min-h-screen bg-gray-50 pt-[60px] pb-28 md:mt-0 md:pt-0 md:pb-16">
      <div className="md:border-b md:border-gray-200 md:bg-white">
        <div className="fixed inset-x-0 top-0 z-[60] grid h-[60px] grid-cols-[40px_1fr_auto] items-center gap-2 border-b border-gray-200 bg-white px-4 md:hidden">
          <button
            type="button"
            onClick={() => router.push("/favorites/loading-orders")}
            className="flex h-9 w-9 items-center justify-center rounded-full text-gray-950 active:bg-gray-100"
            aria-label="返回装车列表"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className="min-w-0 truncate text-center text-xl font-bold tracking-tight text-gray-950">
            装车单详情
          </h1>
          <div className="flex items-center gap-1.5">
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
              合同未完结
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

        <div className="gxt-container hidden px-4 py-6 md:block md:px-8">
          <div className="hidden items-center justify-between gap-3 md:flex">
            <h1 className="text-3xl font-extrabold text-gray-900">装车单详情</h1>
            <Button
              variant="outline"
              onClick={() => router.push("/favorites/loading-orders")}
              className="h-8 rounded-full px-3 text-xs font-semibold"
            >
              <ChevronLeft className="mr-1 h-3 w-3" />
              返回装车列表
            </Button>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-4 md:px-8 md:py-6">
        {loading ? (
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载装车单...
          </div>
        ) : !order ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-4 py-16 text-center text-sm text-gray-400">
            未找到该装车单。
          </div>
        ) : (
          <div className="space-y-5">
            <DocumentFlowSection docType="loading" docId={order.id} />

            {order.contractOrderId ? (
              <section className="hidden rounded-3xl border border-gray-200 bg-white p-6 md:block">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-base font-semibold text-gray-900">本合同装车单</div>
                    <div className="mt-1 text-sm text-gray-500">
                      显示合同 {order.contractNoSnapshot || "—"} 下的全部装车单，点击可进入详情。
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-gray-500">
                    {loadingRelatedOrders ? "加载中..." : `共 ${relatedOrders.length} 张`}
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  {loadingRelatedOrders ? (
                    <div className="flex items-center justify-center gap-2 rounded-2xl border border-gray-100 bg-gray-50 px-4 py-8 text-sm text-gray-500">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      正在加载本合同装车单...
                    </div>
                  ) : relatedOrders.length ? (
                    relatedOrders.map((item) => {
                      const isCurrent = item.id === order.id;
                      return isCurrent ? (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-lg font-semibold text-gray-900">
                                  LC{String(item.id).padStart(6, "0")}
                                </span>
                                <span className="rounded-full border border-amber-200 bg-white px-2.5 py-1 text-xs font-semibold text-amber-700">
                                  当前查看
                                </span>
                              </div>
                              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600">
                                <span>装货厂家：{item.factoryName || "—"}</span>
                                <span>创建时间：{formatLoadingOrderDateTime(item.createdAt)}</span>
                                <span>
                                  总重量：
                                  {item.totalWeightTon != null
                                    ? `${item.totalWeightTon.toLocaleString("zh-CN", {
                                        maximumFractionDigits: 3,
                                      })}吨`
                                    : "—"}
                                </span>
                              </div>
                            </div>
                            <div className="text-sm font-medium text-amber-700">当前页</div>
                          </div>
                        </div>
                      ) : (
                        <Link
                          key={item.id}
                          href={`/favorites/loading-orders/${item.id}`}
                          className="block rounded-2xl border border-gray-200 px-4 py-4 transition-colors hover:border-gray-300 hover:bg-gray-50"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-lg font-semibold text-gray-900">
                                  LC{String(item.id).padStart(6, "0")}
                                </span>
                                <span className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-600">
                                  {item.isDelivered ? "已发货" : "装车单"}
                                </span>
                              </div>
                              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600">
                                <span>装货厂家：{item.factoryName || "—"}</span>
                                <span>创建时间：{formatLoadingOrderDateTime(item.createdAt)}</span>
                                <span>
                                  总重量：
                                  {item.totalWeightTon != null
                                    ? `${item.totalWeightTon.toLocaleString("zh-CN", {
                                        maximumFractionDigits: 3,
                                      })}吨`
                                    : "—"}
                                </span>
                              </div>
                            </div>
                            <div className="text-sm font-medium text-gray-500">查看详情</div>
                          </div>
                        </Link>
                      );
                    })
                  ) : (
                    <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-400">
                      当前合同下暂无其他装车单。
                    </div>
                  )}
                </div>
              </section>
            ) : null}

            <div className="grid gap-4 md:hidden">
              <section className="rounded-[16px] border border-gray-200 bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="text-xl font-bold text-gray-950">装车信息</div>
                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                      当前节点
                    </span>
                  </div>
                  <span className="text-3xl leading-none text-gray-600">›</span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-gray-50 px-3 py-3">
                    <div className="text-xs text-slate-500">装货厂家</div>
                    <div className="mt-1 truncate text-sm font-semibold text-slate-950">
                      {order.factoryName}
                    </div>
                  </div>
                  <div className="rounded-xl bg-gray-50 px-3 py-3">
                    <div className="text-xs text-slate-500">创建时间</div>
                    <div className="mt-1 truncate text-sm font-semibold text-slate-950">
                      {formatLoadingOrderDateTime(order.createdAt)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-gray-50 px-3 py-3">
                    <div className="text-xs text-slate-500">总重量</div>
                    <div className="mt-1 text-sm font-semibold text-slate-950">
                      {formatWeight(order.totalWeightTon, "吨")}
                    </div>
                  </div>
                  <div className="rounded-xl bg-gray-50 px-3 py-3">
                    <div className="text-xs text-slate-500">状态</div>
                    <div className="mt-1">
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-sm font-bold text-amber-700">
                        进行中
                      </span>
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
              </section>

              {editorOpen ? (
                <LoadingOrderEditor
                  order={order}
                  onSaved={setOrder}
                  defaultEditing
                  onClose={() => setEditorOpen(false)}
                />
              ) : null}

              {!editorOpen ? (
                <section className="rounded-[16px] border border-gray-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-base font-bold text-gray-950">装车内容</div>
                      <div className="mt-1 text-sm text-gray-500">
                        生成时间：{formatLoadingOrderDateTime(order.createdAt)}
                      </div>
                    </div>
                    <div className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">
                      {order.listNameSnapshot || "手录链路"}
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    {order.items.map((item, index) => {
                      const packCountText =
                        resolveLoadingOrderPackCountText(item) || item.warehouseSnapshot || "—";
                      const loadingWeightText = buildLoadingOrderWeightText(item) || "—";

                      return (
                        <article
                          key={item.id}
                          className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
                        >
                          <div className="grid grid-cols-2 bg-slate-50">
                            <div className="min-w-0 px-4 py-3">
                              <div className="break-words text-sm font-bold leading-6 text-slate-900">
                                {index + 1}. {item.productNameSnapshot || "—"}
                              </div>
                            </div>
                            <div className="min-w-0 break-words px-4 py-3 text-left text-sm font-semibold leading-6 text-slate-500 [overflow-wrap:anywhere]">
                              规格：{item.specSnapshot || "—"}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 border-t border-slate-100">
                            <div className="px-4 py-3">
                              <div className="flex items-center justify-between gap-3">
                                <div className="shrink-0 text-[11px] text-slate-500">件支信息</div>
                                <div className="min-w-0 break-words text-right text-sm font-semibold text-slate-950">
                                  {packCountText}
                                </div>
                              </div>
                            </div>
                            <div className="px-4 py-3">
                              <div className="flex items-center justify-between gap-3">
                                <div className="shrink-0 text-[11px] text-slate-500">装车数量</div>
                                <div className="min-w-0 break-words text-right text-sm font-semibold text-slate-950">
                                  {buildLoadingOrderQuantityText(item)}
                                </div>
                              </div>
                            </div>
                            <div className="px-4 py-3">
                              <div className="flex items-center justify-between gap-3">
                                <div className="shrink-0 text-[11px] text-slate-500">装车重量</div>
                                <div className="min-w-0 text-right text-sm font-semibold text-slate-950">
                                  {loadingWeightText}
                                </div>
                              </div>
                            </div>
                            <div className="px-4 py-3">
                              <div className="flex items-center justify-between gap-3">
                                <div className="shrink-0 text-[11px] text-slate-500">来源仓库</div>
                                <div className="min-w-0 break-words text-right text-sm font-semibold text-slate-700">
                                  {item.warehouseSnapshot || "—"}
                                </div>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ) : null}
            </div>

            <div className="hidden rounded-3xl border border-gray-200 bg-white p-5 md:block">
              <div className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-1">
                <Button
                  onClick={handleCopy}
                  disabled={copying}
                  className="h-8 shrink-0 rounded-full bg-gray-900 px-3 text-xs font-semibold text-white hover:bg-black disabled:bg-gray-300 sm:h-9 sm:px-4 sm:text-sm"
                >
                  <Copy className="mr-1 h-3.5 w-3.5 sm:mr-1.5 sm:h-4 sm:w-4" />
                  {copying ? "复制中..." : "复制内容"}
                </Button>
                <Button
                  variant="outline"
                  onClick={handleExportPdf}
                  disabled={exporting}
                  className="h-8 shrink-0 rounded-full px-3 text-xs font-semibold sm:h-9 sm:px-4 sm:text-sm"
                >
                  <Download className="mr-1 h-3.5 w-3.5 sm:mr-1.5 sm:h-4 sm:w-4" />
                  {exporting ? "导出中..." : "下载 PDF"}
                </Button>
                <Button
                  variant="outline"
                  onClick={handleOpenDeliveryPicker}
                  className="h-8 shrink-0 rounded-full px-3 text-xs font-semibold sm:h-9 sm:px-4 sm:text-sm"
                >
                  生成发货单
                </Button>
                <Button
                  variant="outline"
                  onClick={handleOpenPurchasePicker}
                  disabled={creatingPurchaseOrder || !hasPendingPurchaseItems}
                  className="h-8 shrink-0 rounded-full px-3 text-xs font-semibold sm:h-9 sm:px-4 sm:text-sm"
                >
                  {!hasPendingPurchaseItems
                    ? "无可生成商品"
                    : creatingPurchaseOrder
                      ? "生成中..."
                      : "生成进货单"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setEditorOpen((prev) => !prev)}
                  className="h-8 shrink-0 rounded-full px-3 text-xs font-semibold sm:h-9 sm:px-4 sm:text-sm"
                >
                  <Pencil className="mr-1 h-3.5 w-3.5 sm:mr-1.5 sm:h-4 sm:w-4" />
                  {editorOpen ? "收起编辑" : "编辑信息"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => router.push("/favorites/loading-orders")}
                  className="h-8 shrink-0 rounded-full px-3 text-xs font-semibold sm:h-9 sm:px-4 sm:text-sm"
                >
                  装车列表
                </Button>
                <Button
                  variant="outline"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="h-8 shrink-0 rounded-full border-red-200 px-3 text-xs font-semibold text-red-600 hover:bg-red-50 sm:h-9 sm:px-4 sm:text-sm"
                >
                  <Trash2 className="mr-1 h-3.5 w-3.5 sm:mr-1.5 sm:h-4 sm:w-4" />
                  {deleting ? "撤销中..." : "撤销装车"}
                </Button>
              </div>

              <div className="mt-5 border-t border-gray-100 pt-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-2xl font-bold text-gray-900">天津市钢信通装车单</div>
                    <div className="mt-2 text-sm text-gray-500">
                      装车单号：LC{String(order.id).padStart(6, "0")}
                    </div>
                  </div>
                  <div className="rounded-full bg-gray-100 px-4 py-2 text-sm font-semibold text-gray-700">
                    {order.listNameSnapshot || "手录链路"}
                  </div>
                </div>

                <div className="mt-5 rounded-2xl border border-gray-200 bg-gray-50/60 px-5 py-4">
                  <div className="grid grid-cols-4 gap-x-8 gap-y-4">
                    <div>
                      <div className="text-xs font-medium tracking-wide text-gray-500">合同号</div>
                      <div className="mt-1 text-sm font-semibold text-gray-900">
                        {order.contractNoSnapshot || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium tracking-wide text-gray-500">需方</div>
                      <div className="mt-1 text-sm font-semibold text-gray-900">
                        {order.buyerNameSnapshot || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium tracking-wide text-gray-500">
                        装货厂家
                      </div>
                      <div className="mt-1 text-sm font-semibold text-gray-900">
                        {order.factoryName}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium tracking-wide text-gray-500">
                        生成时间
                      </div>
                      <div className="mt-1 text-sm font-semibold text-gray-900">
                        {formatLoadingOrderDateTime(order.createdAt)}
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 border-t border-gray-200 pt-3">
                    <div className="grid grid-cols-5 gap-x-6 gap-y-2 text-xs text-gray-500">
                      <div>
                        <div className="text-[11px] tracking-wide text-gray-400">来源留货单</div>
                        <div className="mt-1 text-xs text-gray-600">{sourceLabel}</div>
                      </div>
                      <div>
                        <div className="text-[11px] tracking-wide text-gray-400">来源清单</div>
                        <div className="mt-1 text-xs text-gray-600">
                          {order.listNameSnapshot || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] tracking-wide text-gray-400">公司名称</div>
                        <div className="mt-1 text-xs text-gray-600">{order.companyName || "—"}</div>
                      </div>
                      <div>
                        <div className="text-[11px] tracking-wide text-gray-400">提货人</div>
                        <div className="mt-1 text-xs text-gray-600">
                          {order.pickupPerson || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] tracking-wide text-gray-400">车号</div>
                        <div className="mt-1 text-xs text-gray-600">{order.truckPlate || "—"}</div>
                      </div>
                    </div>
                  </div>
                </div>

                {editorOpen ? (
                  <div className="mt-5">
                    <LoadingOrderEditor
                      order={order}
                      onSaved={setOrder}
                      defaultEditing
                      onClose={() => setEditorOpen(false)}
                    />
                  </div>
                ) : (
                  <>
                    <div className="mt-5">
                      <div className="mb-3 flex items-center justify-between">
                        <div className="text-sm font-semibold text-gray-900">装车明细</div>
                        <div className="text-xs text-gray-400">共 {order.itemCount} 项</div>
                      </div>
                      <div className="overflow-hidden rounded-2xl border border-gray-200">
                        <div className="grid grid-cols-[56px_1.4fr_1fr_1fr_120px_130px] bg-gray-100 px-4 py-3 text-sm font-semibold text-gray-700">
                          <div className="text-center">No.</div>
                          <div>商品</div>
                          <div>规格</div>
                          <div>件支信息</div>
                          <div>留货数量</div>
                          <div>装车重量</div>
                        </div>
                        {order.items.map((item, index) => (
                          <div
                            key={item.id}
                            className="grid grid-cols-[56px_1.4fr_1fr_1fr_120px_130px] items-start border-t border-gray-100 px-4 py-4 text-sm text-gray-700 transition-colors hover:bg-gray-50/80"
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
                            <div className="text-gray-500">
                              {resolveLoadingOrderPackCountText(item) || "—"}
                            </div>
                            <div className="font-semibold text-gray-700">
                              {formatPdfLoadingReservedQuantity(item)}
                            </div>
                            <div className="font-semibold text-gray-900">
                              {formatPdfLoadingActualWeight(item)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-5 rounded-2xl border border-gray-200 bg-gray-50/70 px-5 py-4">
                      <div className="flex items-end justify-between">
                        <div className="text-sm text-gray-500">
                          汇总口径以装车明细数量与重量为准
                        </div>
                        <div className="flex gap-3">
                          <div className="rounded-2xl bg-white px-4 py-3 text-right">
                            <div className="text-xs font-medium tracking-wide text-gray-400">
                              总项数
                            </div>
                            <div className="mt-1 text-lg font-semibold text-gray-900">
                              {order.itemCount} 项
                            </div>
                          </div>
                          <div className="rounded-2xl bg-white px-4 py-3 text-right">
                            <div className="text-xs font-medium tracking-wide text-gray-400">
                              总重量
                            </div>
                            <div className="mt-1 text-xl font-bold text-gray-900">
                              {formatWeight(order.totalWeightTon, "吨")}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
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
              <Download className="h-[22px] w-[22px]" />
              <span>{exporting ? "导出中" : "PDF"}</span>
            </button>
            <button
              type="button"
              onClick={handleOpenDeliveryPicker}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950"
            >
              <Truck className="h-[22px] w-[22px]" />
              <span>发货单</span>
            </button>
            <button
              type="button"
              onClick={handleOpenPurchasePicker}
              disabled={creatingPurchaseOrder || !hasPendingPurchaseItems}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950 disabled:text-gray-400"
            >
              <FileText className="h-[22px] w-[22px]" />
              <span>
                {!hasPendingPurchaseItems ? "无进货" : creatingPurchaseOrder ? "生成中" : "进货单"}
              </span>
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-red-600 disabled:text-red-300"
            >
              <Trash2 className="h-[22px] w-[22px]" />
              <span>{deleting ? "撤销中" : "撤销"}</span>
            </button>
          </div>
          <div className="mx-auto mt-3.5 h-1.5 w-32 rounded-full bg-black" />
        </div>
      ) : null}
      {deliveryPickerOpen && order ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="border-b border-gray-200 px-5 py-4">
              <div className="text-lg font-bold text-gray-900">选择发货商品</div>
              <div className="mt-1 text-sm text-gray-500">
                可一次勾选一个车次里需要进入本次发货单的商品。
              </div>
            </div>
            <div className="max-h-[60vh] space-y-3 overflow-y-auto px-5 py-4">
              {order.items.map((item) => (
                <label
                  key={`delivery-picker-${item.id}`}
                  className="flex cursor-pointer items-start gap-3 rounded-2xl border border-gray-200 px-4 py-3"
                >
                  <input
                    type="checkbox"
                    checked={selectedDeliveryItemIds.includes(item.id)}
                    onChange={() => toggleDeliveryItem(item.id)}
                    className="mt-1 h-4 w-4 rounded border-gray-300"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-gray-900">
                      {item.productNameSnapshot}
                    </div>
                    <div className="mt-1 text-xs text-gray-500">
                      合同：{item.sourceContractNoSnapshot || order.contractNoSnapshot || "未识别"}{" "}
                      ｜ 规格：
                      {item.specSnapshot || "—"}
                    </div>
                    <div className="mt-1 text-xs text-gray-500">
                      数量：{buildLoadingOrderQuantityText(item)} ｜ 重量：
                      {buildLoadingOrderWeightText(item) || "—"}
                    </div>
                  </div>
                </label>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-gray-200 px-5 py-4">
              <div className="text-sm text-gray-500">
                已勾选 {selectedDeliveryItemIds.length} 项
              </div>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  onClick={() => setDeliveryPickerOpen(false)}
                  className="rounded-full"
                >
                  取消
                </Button>
                <Button
                  onClick={handleGoCreateDelivery}
                  className="rounded-full bg-gray-900 text-white hover:bg-black"
                >
                  下一步填写发货单
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
      {purchasePickerOpen && order ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="border-b border-gray-200 px-5 py-4">
              <div className="text-lg font-bold text-gray-900">选择进货商品</div>
              <div className="mt-1 text-sm text-gray-500">
                同一个供应商的商品生成一张进货单；不同供应商请分批生成。
              </div>
            </div>
            <div className="max-h-[60vh] space-y-4 overflow-y-auto px-5 py-4">
              {purchaseGroups.map(([supplierName, items]) => (
                <section key={supplierName} className="rounded-2xl border border-gray-200">
                  <div className="border-b border-gray-100 px-4 py-3 text-sm font-semibold text-gray-900">
                    供应商：{supplierName}
                  </div>
                  <div className="space-y-2 p-4">
                    {items.map((item) => (
                      <label
                        key={`purchase-picker-${item.id}`}
                        className="flex items-start gap-3 rounded-2xl border border-gray-200 px-4 py-3"
                      >
                        <input
                          type="checkbox"
                          checked={selectedPurchaseItemIds.includes(item.id)}
                          onChange={() => togglePurchaseItem(item.id)}
                          disabled={item.generatedPurchaseOrderId != null}
                          className="mt-1 h-4 w-4 rounded border-gray-300"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="text-sm font-semibold text-gray-900">
                              {item.productNameSnapshot}
                            </div>
                            {item.generatedPurchaseOrderId != null ? (
                              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-500">
                                已生成
                              </span>
                            ) : (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-700">
                                可生成
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-xs text-gray-500">
                            合同：
                            {item.sourceContractNoSnapshot ||
                              order.contractNoSnapshot ||
                              "未识别"}{" "}
                            ｜ 规格：
                            {item.specSnapshot || "—"}
                          </div>
                          <div className="mt-1 text-xs text-gray-500">
                            数量：{buildLoadingOrderQuantityText(item)} ｜ 重量：
                            {buildLoadingOrderWeightText(item) || "—"}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </section>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-gray-200 px-5 py-4">
              <div className="text-sm text-gray-500">
                已勾选 {selectedPurchaseItemIds.length} 项
              </div>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  onClick={() => setPurchasePickerOpen(false)}
                  className="rounded-full"
                >
                  取消
                </Button>
                <Button
                  onClick={() => void handleCreatePurchaseOrder()}
                  disabled={creatingPurchaseOrder || selectedPurchaseItemIds.length === 0}
                  className="rounded-full bg-gray-900 text-white hover:bg-black disabled:bg-gray-300"
                >
                  {creatingPurchaseOrder ? "生成中..." : "生成进货单"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
