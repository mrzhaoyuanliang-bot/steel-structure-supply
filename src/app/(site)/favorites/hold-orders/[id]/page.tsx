// src/app/(site)/favorites/hold-orders/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import { Ban, ChevronLeft, Copy, Download, Loader2, Trash2 } from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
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
import type { HoldOrderDetail } from "@/types/hold-order";
import { applyChineseFont } from "@/utils/jspdf-chinese-font";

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

      doc.setFont("ArialUnicodeMS", "normal");
      doc.setFontSize(16);
      doc.text("天津市钢信通留货单", 14, 18);
      doc.setFontSize(10);
      doc.text(`合同号：${order.contractNoSnapshot || "—"}`, 14, 26);
      doc.text(`需方：${order.buyerNameSnapshot || "—"}`, 120, 26);
      doc.text(`来源清单：${order.listNameSnapshot || "—"}`, 14, 32);
      doc.text(`留货地点：${order.factoryName}`, 120, 32);
      doc.text(`供应商：${order.supplierNameSnapshot || "—"}`, 120, 38);
      doc.text(`生成时间：${formatHoldOrderDateTime(order.createdAt)}`, 14, 38);

      autoTable(doc, {
        startY: 44,
        head: [["序号", "品种", "合同规格", "原始采购规格", "数量", "件数", "支数", "件支信息"]],
        body: order.items.map((item, index) => [
          String(index + 1),
          item.productNameSnapshot || "—",
          item.specSnapshot || "—",
          item.originalSpecSnapshot || item.specSnapshot || "—",
          item.quantityTon == null ? "—" : String(item.quantityTon),
          item.quantityCase == null ? "—" : String(item.quantityCase),
          item.quantityPiece == null ? "—" : String(item.quantityPiece),
          item.packCountPerUnit || "—",
        ]),
        styles: {
          font: "ArialUnicodeMS",
          fontStyle: "normal",
          fontSize: 10,
          textColor: [31, 41, 55],
        },
        headStyles: {
          fillColor: [31, 41, 55],
          textColor: [255, 255, 255],
          font: "ArialUnicodeMS",
          fontStyle: "normal",
        },
      });

      const endY = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 60;
      doc.text(`共${order.itemCount}项`, 14, endY + 12);
      const factoryLine = splitHoldOrderFactoryLine(order.factoryName);
      const factoryY = endY + 18;
      const prefixWidth = doc.getTextWidth(factoryLine.prefix);
      const factoryWidth = doc.getTextWidth(factoryLine.factoryName);
      doc.text(factoryLine.prefix, 14, factoryY);
      doc.text(factoryLine.factoryName, 14 + prefixWidth, factoryY);
      doc.line(14 + prefixWidth, factoryY + 0.8, 14 + prefixWidth + factoryWidth, factoryY + 0.8);
      doc.text(factoryLine.suffix, 14 + prefixWidth + factoryWidth, factoryY);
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
      if (order.contractOrderId) targetQuery.set("contractId", String(order.contractOrderId));
      if (!json?.reused) {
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
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container flex items-center justify-between px-4 py-6 md:px-8">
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

            {order.status === "VOID" ? (
              <section className="rounded-3xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-700 shadow-sm">
                该留货单已作废。当前仅保留查看、复制、导出和删除能力，不允许再编辑或建立库存。
              </section>
            ) : null}

            <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-5 flex flex-col gap-4 border-b border-gray-200 pb-5">
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold tracking-[0.28em] text-slate-400">HOLD ORDER</div>
                    <div className="mt-2 flex flex-wrap items-end gap-x-4 gap-y-2">
                      <div className="text-3xl font-black tracking-tight text-gray-900">
                        LH{String(order.id).padStart(6, "0")}
                      </div>
                      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                        {order.status === "VOID" ? "已作废" : "留货单"}
                      </span>
                    </div>
                    <div className="mt-2 text-sm text-gray-500">
                      作为库存与进货单的来源单据，明细统一在下方维护。
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 md:justify-end">
                    <Button
                      onClick={() => void handleCreateInventory()}
                      disabled={creatingInventory || order.status === "VOID"}
                      className="h-9 rounded-full px-4 text-sm font-semibold"
                    >
                      {creatingInventory ? "入库中..." : "入库 / 建立库存"}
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

              <div className="px-1">
                <div className="grid gap-x-8 gap-y-4 md:grid-cols-3">
                  <div className="min-w-0">
                    <div className="text-xs text-gray-500">合同号</div>
                    <div
                      className="mt-1 truncate text-lg font-semibold text-gray-900"
                      title={order.contractNoSnapshot || "—"}
                    >
                      {order.contractNoSnapshot || "—"}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-gray-500">客户</div>
                    <div
                      className="mt-1 truncate text-lg font-semibold text-gray-900"
                      title={order.buyerNameSnapshot || "—"}
                    >
                      {order.buyerNameSnapshot || "—"}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-gray-500">创建时间</div>
                    <div
                      className="mt-1 truncate text-lg font-semibold text-gray-900"
                      title={formatHoldOrderDateTime(order.createdAt)}
                    >
                      {formatHoldOrderDateTime(order.createdAt)}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-gray-500">供应商</div>
                    <div
                      className="mt-1 truncate text-base font-semibold text-gray-900"
                      title={order.supplierNameSnapshot || "—"}
                    >
                      {order.supplierNameSnapshot || "—"}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-gray-500">留货地点</div>
                    <div className="mt-1 truncate text-base font-semibold text-gray-900" title={order.factoryName}>
                      {order.factoryName}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-gray-500">来源清单</div>
                    <div
                      className="mt-1 truncate text-base font-semibold text-gray-900"
                      title={order.listNameSnapshot || "—"}
                    >
                      {order.listNameSnapshot || "—"}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-gray-500">明细条数</div>
                    <div className="mt-1 text-base font-semibold text-gray-900">{order.itemCount} 条</div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-gray-500">备注</div>
                    <div className="mt-1 truncate text-base font-semibold text-gray-900" title={order.remark || "—"}>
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
    </main>
  );
}
