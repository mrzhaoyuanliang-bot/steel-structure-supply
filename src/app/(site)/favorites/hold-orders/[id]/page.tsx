// src/app/(site)/favorites/hold-orders/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronLeft, Copy, Download, Loader2, Trash2 } from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import HoldOrderEditor from "@/components/favorites/HoldOrderEditor";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import {
  buildHoldOrderCopyText,
  buildHoldOrderItemLine,
  formatHoldOrderDateTime,
  splitHoldOrderFactoryLine,
} from "@/lib/hold-order-format";
import type { HoldOrderDetail } from "@/types/hold-order";
import { applyChineseFont } from "@/utils/jspdf-chinese-font";

function getHoldOrderItemQuantityText(item: HoldOrderDetail["items"][number]) {
  return buildHoldOrderItemLine(item).split("  ").slice(-1)[0] || "—";
}

export default function HoldOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<HoldOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [copying, setCopying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [openingLoading, setOpeningLoading] = useState(false);
  const [nextStepOpen, setNextStepOpen] = useState(false);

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
      doc.text(`留货厂家：${order.factoryName}`, 120, 32);
      doc.text(`生成时间：${formatHoldOrderDateTime(order.createdAt)}`, 14, 38);

      autoTable(doc, {
        startY: 44,
        head: [["序号", "商品", "规格", "件支信息", "留货数量"]],
        body: order.items.map((item, index) => [
          String(index + 1),
          item.productNameSnapshot,
          item.specSnapshot || "—",
          item.packCountPerUnit || "—",
          buildHoldOrderItemLine(item).split("  ").slice(-1)[0] || "—",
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

  const handleOpenLoadingOrder = async () => {
    if (!order || openingLoading) return;
    try {
      setNextStepOpen(false);
      setOpeningLoading(true);
      const res = await fetch(`/api/loading-orders/from-hold-order/${order.id}`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order?.id) {
        throw new Error(json?.msg || "打开装车单失败");
      }
      router.push(`/favorites/loading-orders/${json.order.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "打开装车单失败");
    } finally {
      setOpeningLoading(false);
    }
  };

  const handleOpenDeliveryOrder = () => {
    if (!order?.contractOrderId) {
      toast.error("当前留货单未关联合同，无法直接发货");
      return;
    }

    setNextStepOpen(false);
    router.push(`/favorites/delivery-orders/create?contractId=${order.contractOrderId}&holdOrderId=${order.id}`);
  };

  const nextStepButtonText = openingLoading ? "打开中..." : "下一步";

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="md:hidden">
            <div className="rounded-[28px] border border-gray-100 bg-gradient-to-b from-white to-gray-50/80 px-5 py-6 shadow-sm">
              <div className="text-center">
                <h1 className="text-[30px] font-extrabold tracking-tight text-gray-900">留货单详情</h1>
              </div>
              <div className="mt-5 flex justify-center">
                <div className="flex flex-wrap justify-center gap-3">
                  <div className="relative">
                    <Button
                      onClick={() => setNextStepOpen((prev) => !prev)}
                      disabled={openingLoading}
                      className="h-11 rounded-full px-5 text-base font-semibold shadow-sm"
                    >
                      {nextStepButtonText}
                      <ChevronDown className="ml-1.5 h-4 w-4" />
                    </Button>
                    {nextStepOpen ? (
                      <div className="absolute left-0 z-20 mt-2 w-40 rounded-2xl border border-gray-200 bg-white p-2 shadow-lg">
                        <button
                          type="button"
                          onClick={() => void handleOpenLoadingOrder()}
                          className="flex w-full rounded-xl px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                        >
                          去装车
                        </button>
                        <button
                          type="button"
                          onClick={handleOpenDeliveryOrder}
                          className="mt-1 flex w-full rounded-xl px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                        >
                          去发货
                        </button>
                      </div>
                    ) : null}
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => router.push("/favorites/hold-orders")}
                    className="h-11 rounded-full px-5 text-base font-semibold shadow-sm"
                  >
                    <ChevronLeft className="mr-1.5 h-4 w-4" />
                    返回留货列表
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <div className="hidden items-center justify-between gap-3 md:flex">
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
            <div className="space-y-4 md:hidden">
              <div className="rounded-[28px] border border-gray-200 bg-white p-4 shadow-sm">
                <div className="grid grid-cols-3 gap-2">
                  <Button
                    onClick={handleCopy}
                    disabled={copying}
                    className="h-11 rounded-2xl bg-gray-900 px-2 text-sm font-semibold text-white hover:bg-black disabled:bg-gray-300"
                  >
                    <Copy className="mr-1 h-4 w-4" />
                    {copying ? "复制中" : "复制内容"}
                  </Button>
                <Button
                  variant="outline"
                  onClick={handleExportPdf}
                  disabled={exporting}
                  className="h-11 rounded-2xl px-2 text-sm font-semibold"
                >
                  <Download className="mr-1 h-4 w-4" />
                  {exporting ? "导出中" : "下载PDF"}
                </Button>
                <div className="relative">
                  <Button
                    onClick={() => setNextStepOpen((prev) => !prev)}
                    disabled={openingLoading}
                    className="h-11 rounded-2xl px-2 text-sm font-semibold"
                  >
                    {nextStepButtonText}
                    <ChevronDown className="ml-1 h-4 w-4" />
                  </Button>
                  {nextStepOpen ? (
                    <div className="absolute left-0 z-20 mt-2 w-40 rounded-2xl border border-gray-200 bg-white p-2 shadow-lg">
                      <button
                        type="button"
                        onClick={() => void handleOpenLoadingOrder()}
                        className="flex w-full rounded-xl px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                      >
                        去装车
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenDeliveryOrder}
                        className="mt-1 flex w-full rounded-xl px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                      >
                        去发货
                      </button>
                    </div>
                  ) : null}
                </div>
                <Button
                  variant="outline"
                  onClick={handleDelete}
                    disabled={deleting}
                    className="h-11 rounded-2xl border-red-200 px-2 text-sm font-semibold text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="mr-1 h-4 w-4" />
                    {deleting ? "删除中" : "删除"}
                  </Button>
                </div>
              </div>

              <div className="rounded-[28px] border border-gray-200 bg-white p-5 shadow-sm">
                <div className="rounded-3xl bg-gradient-to-b from-white to-gray-50/80 p-4">
                  <div className="text-center text-[28px] font-extrabold tracking-tight text-gray-900">
                    天津市钢信通留货单
                  </div>
                  <div className="mt-5 space-y-3 text-sm">
                    <div className="rounded-2xl bg-white/80 px-4 py-3">
                      <div className="text-xs font-medium tracking-wide text-gray-400">合同号</div>
                      <div className="mt-1 text-base font-semibold text-gray-800">
                        {order.contractNoSnapshot || "—"}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white/80 px-4 py-3">
                      <div className="text-xs font-medium tracking-wide text-gray-400">需方</div>
                      <div className="mt-1 text-base font-semibold text-gray-800">
                        {order.buyerNameSnapshot || "—"}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white/80 px-4 py-3">
                      <div className="text-xs font-medium tracking-wide text-gray-400">来源清单</div>
                      <div className="mt-1 text-base font-semibold text-gray-800">
                        {order.listNameSnapshot || "—"}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white/80 px-4 py-3">
                      <div className="text-xs font-medium tracking-wide text-gray-400">生成时间</div>
                      <div className="mt-1 text-base font-semibold text-gray-800">
                        {formatHoldOrderDateTime(order.createdAt)}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white/80 px-4 py-3">
                      <div className="text-xs font-medium tracking-wide text-gray-400">留货厂家</div>
                      <div className="mt-1 text-base font-semibold text-gray-800">{order.factoryName}</div>
                    </div>
                  </div>
                </div>

                <div className="mt-5 space-y-3">
                  {order.items.map((item) => (
                    <div key={item.id} className="rounded-3xl border border-gray-200 bg-gray-50 px-4 py-4">
                      <div className="text-lg font-semibold text-gray-900">{item.productNameSnapshot}</div>
                      <div className="mt-2 text-sm text-gray-600">规格：{item.specSnapshot || "—"}</div>
                      <div className="mt-1 text-sm text-gray-500">
                        件支信息：{item.packCountPerUnit || item.warehouseSnapshot || "—"}
                      </div>
                      <div className="mt-3 inline-flex rounded-full bg-red-50 px-3 py-1 text-sm font-semibold text-red-600">
                        {getHoldOrderItemQuantityText(item)}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 border-t border-dashed border-gray-200 pt-4">
                  <div className="flex items-center justify-between rounded-2xl bg-gray-50 px-4 py-3 text-sm text-gray-700">
                    <span>共 {order.itemCount} 项</span>
                    <span>
                      在 <span className="font-semibold text-gray-900">{order.factoryName}</span> 留货
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="hidden rounded-3xl border border-gray-200 bg-white p-5 shadow-sm md:block">
              <div className="flex flex-wrap items-center gap-2 overflow-visible pb-1">
                <Button
                  onClick={handleCopy}
                  disabled={copying}
                  className="h-8 shrink-0 rounded-full bg-gray-900 px-3 text-xs font-semibold text-white hover:bg-black disabled:bg-gray-300 sm:h-9 sm:px-4 sm:text-sm"
                >
                  <Copy className="mr-1 h-3.5 w-3.5 sm:mr-1.5 sm:h-4 sm:w-4" />
                  {copying ? "复制中..." : "复制内容"}
                </Button>
                <div className="relative shrink-0">
                  <Button
                    variant="outline"
                    onClick={() => setNextStepOpen((prev) => !prev)}
                    disabled={openingLoading}
                    className="h-8 shrink-0 rounded-full px-3 text-xs font-semibold sm:h-9 sm:px-4 sm:text-sm"
                  >
                    {nextStepButtonText}
                    <ChevronDown className="ml-1 h-3.5 w-3.5 sm:ml-1.5 sm:h-4 sm:w-4" />
                  </Button>
                  {nextStepOpen ? (
                    <div className="absolute left-0 z-20 mt-2 w-40 rounded-2xl border border-gray-200 bg-white p-2 shadow-lg">
                      <button
                        type="button"
                        onClick={() => void handleOpenLoadingOrder()}
                        className="flex w-full rounded-xl px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                      >
                        去装车
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenDeliveryOrder}
                        className="mt-1 flex w-full rounded-xl px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                      >
                        去发货
                      </button>
                    </div>
                  ) : null}
                </div>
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
                  onClick={handleDelete}
                  disabled={deleting}
                  className="h-8 shrink-0 rounded-full border-red-200 px-3 text-xs font-semibold text-red-600 hover:bg-red-50 sm:h-9 sm:px-4 sm:text-sm"
                >
                  <Trash2 className="mr-1 h-3.5 w-3.5 sm:mr-1.5 sm:h-4 sm:w-4" />
                  {deleting ? "删除中..." : "删除"}
                </Button>
              </div>

              <div className="mt-5 border-t border-gray-100 pt-5">
                <div className="text-2xl font-bold text-gray-900">天津市钢信通留货单</div>
                <div className="mt-3 flex flex-wrap gap-4 text-sm text-gray-500">
                  <span>合同号：{order.contractNoSnapshot || "—"}</span>
                  <span>需方：{order.buyerNameSnapshot || "—"}</span>
                  <span>来源清单：{order.listNameSnapshot || "—"}</span>
                  <span>生成时间：{formatHoldOrderDateTime(order.createdAt)}</span>
                  <span>留货厂家：{order.factoryName}</span>
                </div>
                <div className="mt-5 space-y-3">
                  {order.items.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700"
                    >
                      {buildHoldOrderItemLine(item)}
                    </div>
                  ))}
                </div>
                <div className="mt-5 border-t border-dashed border-gray-200 pt-4 text-sm text-gray-700">
                  <div>共{order.itemCount}项</div>
                  <div className="mt-2">
                    在 <span className="underline underline-offset-4">{order.factoryName}</span> 留货
                  </div>
                </div>
              </div>
            </div>

            <HoldOrderEditor order={order} onSaved={setOrder} />
          </div>
        )}
      </div>
    </main>
  );
}
