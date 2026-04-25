// src/app/(site)/favorites/hold-orders/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import {
  Ban,
  ChevronLeft,
  Copy,
  Download,
  Loader2,
  MoreHorizontal,
  PackageCheck,
  Trash2,
} from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import HoldOrderEditor from "@/components/favorites/HoldOrderEditor";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import {
  buildHoldOrderCopyText,
  formatHoldOrderDateTime,
  splitHoldOrderFactoryLine,
} from "@/lib/hold-order-format";
import type { HoldOrderDetail, HoldOrderListRow } from "@/types/hold-order";
import { applyChineseFont } from "@/utils/jspdf-chinese-font";

function formatHoldPdfQuantity(item: HoldOrderDetail["items"][number]) {
  if (item.quantityTon != null && Number(item.quantityTon) > 0) {
    return `${item.quantityTon}吨`;
  }
  if (item.quantityCase != null && Number(item.quantityCase) > 0) {
    return `${item.quantityCase}件`;
  }
  if (item.quantityPiece != null && Number(item.quantityPiece) > 0) {
    return `${item.quantityPiece}支`;
  }
  return "—";
}

export default function HoldOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<HoldOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [copying, setCopying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [creatingInventory, setCreatingInventory] = useState(false);
  const [relatedOrders, setRelatedOrders] = useState<HoldOrderListRow[]>([]);
  const [loadingRelatedOrders, setLoadingRelatedOrders] = useState(false);

  useEffect(() => {
    const loadOrder = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/hold-orders/${params.id}`, { cache: "no-store" });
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

        setOrder(json.order as HoldOrderDetail);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "加载失败");
      } finally {
        setLoading(false);
      }
    };

    void loadOrder();
  }, [params.id, router]);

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
        const res = await fetch(`/api/hold-orders?${query.toString()}`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok || json?.ok === false || !Array.isArray(json?.rows)) {
          throw new Error(json?.msg || "加载合同留货单失败");
        }
        setRelatedOrders(json.rows as HoldOrderListRow[]);
      } catch (error) {
        if (!alive) return;
        setRelatedOrders([]);
        toast.error(error instanceof Error ? error.message : "加载合同留货单失败");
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
      await navigator.clipboard.writeText(buildHoldOrderCopyText(order));
      toast.success("留货内容已复制");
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
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const marginX = 14;
      const contentWidth = pageWidth - marginX * 2;

      const drawInfoRow = (
        labelLeft: string,
        valueLeft: string,
        labelRight: string,
        valueRight: string,
        y: number
      ) => {
        doc.setFontSize(9);
        doc.setTextColor(107, 114, 128);
        doc.text(labelLeft, marginX + 2, y);
        doc.text(labelRight, marginX + contentWidth / 2 + 2, y);

        doc.setFontSize(10);
        doc.setTextColor(17, 24, 39);
        doc.text(valueLeft, marginX + 2, y + 6);
        doc.text(valueRight, marginX + contentWidth / 2 + 2, y + 6);
      };

      doc.setFont("ArialUnicodeMS", "normal");
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(8, 8, pageWidth - 16, pageHeight - 16, 4, 4, "S");

      doc.setTextColor(17, 24, 39);
      doc.setFontSize(20);
      doc.text("天津市钢信通商贸有限公司", pageWidth / 2, 18, { align: "center" });
      doc.setFontSize(9);
      doc.setTextColor(107, 114, 128);
      doc.text("Tianjin Steel Xintong Trading Co., Ltd.", pageWidth / 2, 24, {
        align: "center",
      });

      doc.setTextColor(17, 24, 39);
      doc.setFontSize(18);
      doc.text("留货单", pageWidth / 2, 34, { align: "center" });
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text(`单号：LH${String(order.id).padStart(6, "0")}`, pageWidth / 2, 40, {
        align: "center",
      });
      doc.setDrawColor(229, 231, 235);
      doc.line(marginX, 45, pageWidth - marginX, 45);

      doc.setFillColor(249, 250, 251);
      doc.roundedRect(marginX, 50, contentWidth, 30, 3, 3, "F");
      drawInfoRow(
        "留货单号",
        `LH${String(order.id).padStart(6, "0")}`,
        "合同号",
        order.contractNoSnapshot || "—",
        57
      );
      drawInfoRow(
        "留货地点",
        order.factoryName || "—",
        "生成时间",
        formatHoldOrderDateTime(order.createdAt),
        69
      );

      doc.setFillColor(255, 255, 255);
      doc.roundedRect(marginX, 84, contentWidth, 30, 3, 3, "S");
      drawInfoRow(
        "需方",
        order.buyerNameSnapshot || "—",
        "供应商",
        order.supplierNameSnapshot || "—",
        91
      );
      drawInfoRow("来源清单", order.listNameSnapshot || "—", "明细数", `${order.itemCount}项`, 103);

      autoTable(doc, {
        startY: 120,
        margin: { left: marginX, right: marginX },
        tableWidth: contentWidth,
        head: [["序号", "品种", "合同规格", "原始采购规格", "件支信息", "数量"]],
        body: order.items.map((item, index) => [
          String(index + 1),
          item.productNameSnapshot || "—",
          item.specSnapshot || "—",
          item.originalSpecSnapshot || item.specSnapshot || "—",
          item.packCountPerUnit || "—",
          formatHoldPdfQuantity(item),
        ]),
        styles: {
          font: "ArialUnicodeMS",
          fontStyle: "normal",
          fontSize: 10,
          textColor: [31, 41, 55],
          cellPadding: { top: 3, right: 2.5, bottom: 3, left: 2.5 },
          lineColor: [229, 231, 235],
          lineWidth: 0.1,
          valign: "middle",
        },
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          font: "ArialUnicodeMS",
          fontStyle: "normal",
          halign: "center",
        },
        bodyStyles: {
          fillColor: [255, 255, 255],
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
        columnStyles: {
          0: { cellWidth: 16, halign: "center" },
          1: { cellWidth: 33 },
          2: { cellWidth: 30 },
          3: { cellWidth: 42 },
          4: { cellWidth: 37 },
          5: { cellWidth: 24, halign: "right" },
        },
      });

      const endY =
        (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 120;

      doc.setFontSize(10);
      doc.setTextColor(17, 24, 39);
      doc.text(`合计：共 ${order.itemCount} 项`, marginX, endY + 10);
      const factoryLine = splitHoldOrderFactoryLine(order.factoryName);
      const factoryY = endY + 16;
      const prefixWidth = doc.getTextWidth(factoryLine.prefix);
      const factoryWidth = doc.getTextWidth(factoryLine.factoryName);
      doc.text(factoryLine.prefix, marginX, factoryY);
      doc.text(factoryLine.factoryName, marginX + prefixWidth, factoryY);
      doc.line(
        marginX + prefixWidth,
        factoryY + 0.8,
        marginX + prefixWidth + factoryWidth,
        factoryY + 0.8
      );
      doc.text(factoryLine.suffix, marginX + prefixWidth + factoryWidth, factoryY);

      const remarkTop = factoryY + 8;
      doc.setDrawColor(229, 231, 235);
      doc.roundedRect(marginX, remarkTop, contentWidth, 18, 2, 2, "S");
      doc.setFontSize(9);
      doc.setTextColor(107, 114, 128);
      doc.text("备注", marginX + 3, remarkTop + 5);
      doc.setFontSize(10);
      doc.setTextColor(17, 24, 39);
      doc.text(order.remark || "—", marginX + 3, remarkTop + 11);

      const signY = remarkTop + 30;
      doc.setFontSize(10);
      doc.text("制单人：", marginX, signY);
      doc.line(marginX + 16, signY + 0.8, marginX + 55, signY + 0.8);
      doc.text("仓库确认：", marginX + 70, signY);
      doc.line(marginX + 90, signY + 0.8, marginX + 130, signY + 0.8);
      doc.text("日期：", marginX + 145, signY);
      doc.line(marginX + 156, signY + 0.8, pageWidth - marginX, signY + 0.8);

      doc.setFontSize(8);
      doc.setTextColor(156, 163, 175);
      doc.text("本单据用于留货执行、仓库确认、打印归档及后续库存/进货追溯。", marginX, 286);
      doc.save(`留货单-${order.factoryName}-${order.id}.pdf`);
    } catch (error) {
      console.error("导出留货单失败:", error);
      toast.error("导出 PDF 失败");
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async () => {
    if (!order || deleting) return;
    if (!window.confirm("确认删除这张留货单吗？删除后不可恢复。")) return;

    try {
      setDeleting(true);
      const res = await fetch(`/api/hold-orders/${order.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "删除失败");
      }

      toast.success("留货单已删除");
      router.push("/favorites/hold-orders");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败");
    } finally {
      setDeleting(false);
    }
  };

  const handleVoid = async () => {
    if (!order || voiding || order.status === "VOID") return;
    if (!window.confirm("确认作废这张留货单吗？作废后不能再编辑或建立库存。")) return;
    const reason = window.prompt("请填写作废原因：", "");
    if (reason === null) return;

    try {
      setVoiding(true);
      const res = await fetch(`/api/hold-orders/${order.id}?action=void`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "作废失败");
      }

      setOrder(json.order as HoldOrderDetail);
      toast.success("留货单已作废");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "作废失败");
    } finally {
      setVoiding(false);
    }
  };

  const handleCreateInventory = async () => {
    if (!order || creatingInventory) return;
    try {
      setCreatingInventory(true);
      const res = await fetch(`/api/hold-orders/${order.id}/create-inventory`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "建立库存失败");
      }
      const targetQuery = new URLSearchParams();
      if (order.contractOrderId) {
        targetQuery.set("contractId", String(order.contractOrderId));
      } else {
        targetQuery.set("holdOrderId", String(order.id));
      }
      router.push(`/favorites/inventory?${targetQuery.toString()}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "建立库存失败");
    } finally {
      setCreatingInventory(false);
    }
  };

  return (
    <main className="-mt-[68px] min-h-screen bg-gray-50 pt-[60px] pb-28 md:mt-0 md:pt-0 md:pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="fixed inset-x-0 top-0 z-[60] grid h-[60px] grid-cols-[40px_1fr_auto] items-center gap-2 border-b border-gray-200 bg-white px-4 md:hidden">
          <button
            type="button"
            onClick={() => router.push("/favorites/hold-orders")}
            className="flex h-9 w-9 items-center justify-center rounded-full text-gray-950 active:bg-gray-100"
            aria-label="返回留货列表"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className="min-w-0 truncate text-center text-xl font-bold tracking-tight text-gray-950">
            留货单详情
          </h1>
          <div className="flex items-center gap-1.5">
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
              {order?.status === "VOID" ? "已作废" : "留货单"}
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
          <h1 className="text-3xl font-extrabold text-gray-900">留货单详情</h1>
          <Button
            variant="outline"
            onClick={() => router.push("/favorites/hold-orders")}
            className="h-8 rounded-full px-3 text-xs font-semibold"
          >
            <ChevronLeft className="mr-1 h-3 w-3" />
            返回留货列表
          </Button>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        {loading ? (
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载留货单...
          </div>
        ) : !order ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-4 py-16 text-center text-sm text-gray-400 shadow-sm">
            未找到该留货单。
          </div>
        ) : (
          <div className="space-y-5">
            <DocumentFlowSection docType="hold" docId={order.id} />

            {order.contractOrderId ? (
              <section className="rounded-[16px] border border-gray-200 bg-white p-4 shadow-sm md:rounded-3xl md:p-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-base font-semibold text-gray-900">本合同留货单</div>
                    <div className="mt-1 text-sm text-gray-500">
                      显示合同 {order.contractNoSnapshot || "—"} 下的全部留货单，点击可进入详情。
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-gray-500">
                    {loadingRelatedOrders ? "加载中..." : `共 ${relatedOrders.length} 张`}
                  </div>
                </div>

                <div className="mt-4 md:overflow-hidden md:rounded-2xl md:border md:border-gray-200">
                  {loadingRelatedOrders ? (
                    <div className="flex items-center justify-center gap-2 rounded-2xl border border-gray-100 bg-gray-50 px-4 py-8 text-sm text-gray-500">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      正在加载本合同留货单...
                    </div>
                  ) : relatedOrders.length ? (
                    <>
                      <div className="space-y-3 md:hidden">
                        {relatedOrders.map((item) => {
                          const isCurrent = item.id === order.id;
                          const card = (
                            <div
                              className={[
                                "rounded-[14px] border px-4 py-4 shadow-sm",
                                isCurrent
                                  ? "border-amber-200 bg-amber-50/70"
                                  : "border-gray-200 bg-white active:bg-gray-50",
                              ].join(" ")}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="text-base font-bold text-gray-950">
                                    LH{String(item.id).padStart(6, "0")}
                                  </div>
                                  <div className="mt-1 text-xs text-gray-500">
                                    {formatHoldOrderDateTime(item.createdAt)}
                                  </div>
                                </div>
                                <span
                                  className={[
                                    "shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                                    isCurrent
                                      ? "border-amber-200 bg-white text-amber-700"
                                      : "border-gray-200 bg-gray-50 text-gray-600",
                                  ].join(" ")}
                                >
                                  {isCurrent
                                    ? "当前查看"
                                    : item.status === "VOID"
                                      ? "已作废"
                                      : "查看详情"}
                                </span>
                              </div>
                              <div className="mt-3 grid grid-cols-2 gap-3">
                                <div className="rounded-xl bg-white/80 px-3 py-3">
                                  <div className="text-xs text-gray-500">留货地点</div>
                                  <div className="mt-1 truncate text-sm font-semibold text-gray-950">
                                    {item.factoryName || "—"}
                                  </div>
                                </div>
                                <div className="rounded-xl bg-white/80 px-3 py-3">
                                  <div className="text-xs text-gray-500">供应商</div>
                                  <div className="mt-1 truncate text-sm font-semibold text-gray-950">
                                    {item.supplierNameSnapshot || "—"}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );

                          return isCurrent ? (
                            <div key={item.id}>{card}</div>
                          ) : (
                            <Link
                              key={item.id}
                              href={`/favorites/hold-orders/${item.id}`}
                              className="block"
                            >
                              {card}
                            </Link>
                          );
                        })}
                      </div>
                      <div className="hidden overflow-x-auto md:block">
                        <div className="min-w-[760px]">
                          <div className="grid grid-cols-[1.2fr_1fr_1fr_1fr_120px] bg-gray-50 px-4 py-3 text-xs font-semibold tracking-wide text-gray-500">
                            <div>留货单号</div>
                            <div>留货地点</div>
                            <div>供应商</div>
                            <div>创建时间</div>
                            <div className="text-right">状态</div>
                          </div>
                          {relatedOrders.map((item) => {
                            const isCurrent = item.id === order.id;
                            const rowClassName = isCurrent
                              ? "bg-amber-50/70 text-amber-900"
                              : "bg-white text-gray-800 hover:bg-gray-50";

                            const row = (
                              <div
                                className={`grid grid-cols-[1.2fr_1fr_1fr_1fr_120px] items-center gap-3 border-t border-gray-200 px-4 py-3 text-sm transition-colors ${rowClassName}`}
                              >
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-gray-900">
                                    LH{String(item.id).padStart(6, "0")}
                                  </span>
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                      isCurrent
                                        ? "border-amber-200 bg-white text-amber-700"
                                        : "border-gray-200 bg-gray-50 text-gray-600"
                                    }`}
                                  >
                                    {isCurrent
                                      ? "当前查看"
                                      : item.status === "VOID"
                                        ? "已作废"
                                        : "留货单"}
                                  </span>
                                </div>
                                <div className="truncate text-gray-700">
                                  {item.factoryName || "—"}
                                </div>
                                <div className="truncate text-gray-700">
                                  {item.supplierNameSnapshot || "—"}
                                </div>
                                <div className="truncate text-gray-700">
                                  {formatHoldOrderDateTime(item.createdAt)}
                                </div>
                                <div className="text-right text-sm font-semibold">
                                  {isCurrent ? "当前页" : "查看详情"}
                                </div>
                              </div>
                            );

                            return isCurrent ? (
                              <div key={item.id}>{row}</div>
                            ) : (
                              <Link
                                key={item.id}
                                href={`/favorites/hold-orders/${item.id}`}
                                className="block"
                              >
                                {row}
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-400">
                      当前合同下暂无其他留货单。
                    </div>
                  )}
                </div>
              </section>
            ) : null}

            {order.status === "VOID" ? (
              <section className="rounded-[16px] border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-700 shadow-sm md:rounded-3xl md:px-5">
                该留货单已作废。当前仅保留查看、复制、导出和删除能力，不允许再编辑或建立库存。
              </section>
            ) : null}

            <section className="rounded-[16px] border border-gray-200 bg-white p-4 shadow-sm md:rounded-3xl md:p-6">
              <div className="mb-4 flex flex-col gap-4 border-b border-gray-200 pb-4 md:mb-5 md:pb-5">
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold tracking-[0.22em] text-slate-400 md:text-xs md:tracking-[0.28em]">
                      HOLD ORDER
                    </div>
                    <div className="mt-2 flex flex-wrap items-end gap-x-4 gap-y-2">
                      <div className="text-xl font-bold tracking-tight text-gray-950 md:text-2xl md:font-black md:text-gray-900">
                        LH{String(order.id).padStart(6, "0")}
                      </div>
                      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                        {order.status === "VOID" ? "已作废" : "留货单"}
                      </span>
                    </div>
                  </div>
                  <div className="hidden flex-wrap items-center gap-2 md:flex md:justify-end">
                    <Button
                      onClick={() => void handleCreateInventory()}
                      disabled={creatingInventory || order.status === "VOID"}
                      className="h-9 rounded-full px-4 text-sm font-semibold"
                    >
                      {creatingInventory ? "进入中..." : "进入库存"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={handleVoid}
                      disabled={voiding || order.status === "VOID"}
                      className="h-9 rounded-full border-amber-200 px-3 text-sm font-medium text-amber-700 hover:bg-amber-50"
                    >
                      <Ban className="mr-1.5 h-4 w-4" />
                      {order.status === "VOID" ? "已作废" : voiding ? "作废中..." : "作废"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={handleCopy}
                      disabled={copying}
                      className="h-9 rounded-full border-gray-200 px-3 text-sm font-medium text-gray-600"
                    >
                      <Copy className="mr-1.5 h-4 w-4" />
                      {copying ? "复制中..." : "复制内容"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={handleExportPdf}
                      disabled={exporting}
                      className="h-9 rounded-full border-gray-200 px-3 text-sm font-medium text-gray-600"
                    >
                      <Download className="mr-1.5 h-4 w-4" />
                      {exporting ? "导出中..." : "下载 PDF"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={handleDelete}
                      disabled={deleting}
                      className="h-9 rounded-full border-red-200 px-3 text-sm font-medium text-red-500 hover:bg-red-50"
                    >
                      <Trash2 className="mr-1.5 h-4 w-4" />
                      {deleting ? "删除中..." : "删除"}
                    </Button>
                  </div>
                </div>
              </div>

              <div className="md:px-1">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-x-8 md:gap-y-4">
                  <div className="min-w-0 rounded-xl bg-gray-50 px-3 py-3 shadow-sm md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-xs text-gray-500">合同号</div>
                    <div
                      className="mt-1 truncate text-sm font-semibold text-gray-950 md:text-lg md:text-gray-900"
                      title={order.contractNoSnapshot || "—"}
                    >
                      {order.contractNoSnapshot || "—"}
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl bg-gray-50 px-3 py-3 shadow-sm md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-xs text-gray-500">客户</div>
                    <div
                      className="mt-1 truncate text-sm font-semibold text-gray-950 md:text-lg md:text-gray-900"
                      title={order.buyerNameSnapshot || "—"}
                    >
                      {order.buyerNameSnapshot || "—"}
                    </div>
                  </div>
                  <div className="col-span-2 min-w-0 rounded-xl bg-gray-50 px-3 py-3 shadow-sm md:col-span-1 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-xs text-gray-500">创建时间</div>
                    <div
                      className="mt-1 truncate text-sm font-semibold text-gray-950 md:text-lg md:text-gray-900"
                      title={formatHoldOrderDateTime(order.createdAt)}
                    >
                      {formatHoldOrderDateTime(order.createdAt)}
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl bg-gray-50 px-3 py-3 shadow-sm md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-xs text-gray-500">供应商</div>
                    <div
                      className="mt-1 truncate text-sm font-semibold text-gray-950 md:text-base md:text-gray-900"
                      title={order.supplierNameSnapshot || "—"}
                    >
                      {order.supplierNameSnapshot || "—"}
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl bg-gray-50 px-3 py-3 shadow-sm md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-xs text-gray-500">留货地点</div>
                    <div
                      className="mt-1 truncate text-sm font-semibold text-gray-950 md:text-base md:text-gray-900"
                      title={order.factoryName}
                    >
                      {order.factoryName}
                    </div>
                  </div>
                  <div className="col-span-2 min-w-0 rounded-xl bg-gray-50 px-3 py-3 shadow-sm md:col-span-1 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-xs text-gray-500">来源清单</div>
                    <div
                      className="mt-1 truncate text-sm font-semibold text-gray-950 md:text-base md:text-gray-900"
                      title={order.listNameSnapshot || "—"}
                    >
                      {order.listNameSnapshot || "—"}
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl bg-gray-50 px-3 py-3 shadow-sm md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-xs text-gray-500">明细条数</div>
                    <div className="mt-1 text-sm font-semibold text-gray-950 md:text-base md:text-gray-900">
                      {order.itemCount} 条
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl bg-gray-50 px-3 py-3 shadow-sm md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
                    <div className="text-xs text-gray-500">备注</div>
                    <div
                      className="mt-1 truncate text-sm font-semibold text-gray-950 md:text-base md:text-gray-900"
                      title={order.remark || "—"}
                    >
                      {order.remark || "—"}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <HoldOrderEditor order={order} onSaved={setOrder} />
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
              onClick={() => void handleCreateInventory()}
              disabled={creatingInventory || order.status === "VOID"}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950 disabled:text-gray-400"
            >
              <PackageCheck className="h-[22px] w-[22px]" />
              <span>{creatingInventory ? "进入中" : "库存"}</span>
            </button>
            <button
              type="button"
              onClick={handleVoid}
              disabled={voiding || order.status === "VOID"}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-amber-700 disabled:text-gray-400"
            >
              <Ban className="h-[22px] w-[22px]" />
              <span>{order.status === "VOID" ? "已作废" : voiding ? "作废中" : "作废"}</span>
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-red-600 disabled:text-red-300"
            >
              <Trash2 className="h-[22px] w-[22px]" />
              <span>{deleting ? "删除中" : "删除"}</span>
            </button>
          </div>
          <div className="mx-auto mt-3.5 h-1.5 w-32 rounded-full bg-black" />
        </div>
      ) : null}
    </main>
  );
}
