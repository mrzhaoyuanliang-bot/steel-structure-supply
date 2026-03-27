// src/app/(site)/favorites/loading-orders/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, Copy, Download, Loader2, Trash2 } from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import LoadingOrderEditor from "@/components/favorites/LoadingOrderEditor";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import {
  buildLoadingOrderCopyText,
  buildLoadingOrderFactoryLine,
  buildLoadingOrderItemLine,
  buildLoadingOrderQuantityText,
  buildLoadingOrderWeightText,
  formatLoadingOrderDateTime,
} from "@/lib/loading-order-format";
import type { LoadingOrderDetail } from "@/types/loading-order";
import { applyChineseFont } from "@/utils/jspdf-chinese-font";

export default function LoadingOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<LoadingOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [copying, setCopying] = useState(false);
  const [exporting, setExporting] = useState(false);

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
      doc.setFontSize(16);
      doc.text("天津市钢信通装车单", 14, 18);
      doc.setFontSize(10);
      doc.text(`合同号：${order.contractNoSnapshot || "—"}`, 14, 26);
      doc.text(`需方：${order.buyerNameSnapshot || "—"}`, 92, 26);
      doc.text(`装货厂家：${order.factoryName}`, 14, 32);
      doc.text(`公司名称：${order.companyName || "—"}`, 92, 32);
      doc.text(`提货人：${order.pickupPerson || "—"}`, 14, 38);
      doc.text(`车号：${order.truckPlate || "—"}`, 92, 38);
      doc.text(`来源清单：${order.listNameSnapshot || "—"}`, 14, 44);
      doc.text(`来源留货单：${order.holdOrderId ? `#${order.holdOrderId}` : "合同直达"}`, 92, 44);
      doc.text(`生成时间：${formatLoadingOrderDateTime(order.createdAt)}`, 14, 50);

      autoTable(doc, {
        startY: 56,
        head: [["序号", "商品", "规格", "件支信息", "装车数量", "重量"]],
        body: order.items.map((item, index) => [
          String(index + 1),
          item.productNameSnapshot,
          item.specSnapshot || "—",
          item.packCountPerUnit || "—",
          buildLoadingOrderQuantityText(item),
          buildLoadingOrderWeightText(item),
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

      const endY = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 72;
      doc.text(`共${order.itemCount}项`, 14, endY + 12);
      doc.text(
        `总重量：${order.totalWeightTon?.toLocaleString("zh-CN", { maximumFractionDigits: 3 }) || "—"}吨`,
        14,
        endY + 18
      );
      doc.text(buildLoadingOrderFactoryLine(order.factoryName), 14, endY + 24);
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
    if (!window.confirm("确认删除这张装车单吗？删除后不可恢复。")) return;

    try {
      setDeleting(true);
      const res = await fetch(`/api/loading-orders/${order.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "删除失败");
      }

      toast.success("装车单已删除");
      router.push(order.holdOrderId ? `/favorites/hold-orders/${order.holdOrderId}` : "/favorites/loading-orders");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败");
    } finally {
      setDeleting(false);
    }
  };

  const formatWeight = (value: number | null, suffix: string) => {
    if (value == null || value <= 0) return "—";
    return `${value.toLocaleString("zh-CN", { maximumFractionDigits: 3 })}${suffix}`;
  };

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="md:hidden">
            <div className="rounded-[28px] border border-gray-100 bg-gradient-to-b from-white to-gray-50/80 px-5 py-6 shadow-sm">
              <div className="text-center">
                <h1 className="text-[30px] font-extrabold tracking-tight text-gray-900">装车单详情</h1>
              </div>
              <div className="mt-5 flex justify-center">
                <Button
                  variant="outline"
                  onClick={() => router.push("/favorites/loading-orders")}
                  className="h-11 rounded-full px-5 text-base font-semibold shadow-sm"
                >
                  <ChevronLeft className="mr-1.5 h-4 w-4" />
                  返回装车列表
                </Button>
              </div>
            </div>
          </div>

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

      <div className="gxt-container px-4 py-6 md:px-8">
        {loading ? (
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载装车单...
          </div>
        ) : !order ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-4 py-16 text-center text-sm text-gray-400 shadow-sm">
            未找到该装车单。
          </div>
        ) : (
          <div className="space-y-5">
            <DocumentFlowSection docType="loading" docId={order.id} />
            <div className="grid gap-4 md:hidden">
              <section className="rounded-[28px] border border-gray-200 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-[0.24em] text-gray-400">
                      Loading Order
                    </div>
                    <div className="mt-2 text-2xl font-black tracking-tight text-gray-900">装车单</div>
                    <div className="mt-1 text-sm font-semibold text-gray-500">
                      {order.contractNoSnapshot || "未关联合同"}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-emerald-50 px-3 py-2 text-right">
                    <div className="text-[11px] font-medium text-emerald-600">总重量</div>
                    <div className="mt-1 text-lg font-black text-emerald-700">
                      {formatWeight(order.totalWeightTon, "吨")}
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-[11px] text-gray-500">需方</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">
                      {order.buyerNameSnapshot || "—"}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-[11px] text-gray-500">装货厂家</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{order.factoryName}</div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-[11px] text-gray-500">留货来源</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">
                      {order.holdOrderId ? `#${order.holdOrderId}` : "合同直达"}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3">
                    <div className="text-[11px] text-gray-500">条目数量</div>
                    <div className="mt-1 text-sm font-semibold text-gray-900">{order.itemCount} 项</div>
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
                    <Download className="mr-1.5 h-4 w-4" />
                    {exporting ? "导出中..." : "下载 PDF"}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      router.push(
                        order
                          ? `/favorites/delivery-orders/create?loadingOrderIds=${order.id}`
                          : "/favorites/delivery-orders"
                      )
                    }
                    className="col-span-2 h-11 rounded-2xl text-sm font-semibold"
                  >
                    生成发货单
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => router.push("/favorites/loading-orders")}
                    className="h-11 rounded-2xl text-sm font-semibold"
                  >
                    装车列表
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleDelete}
                    disabled={deleting}
                    className="h-11 rounded-2xl border-red-200 text-sm font-semibold text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="mr-1.5 h-4 w-4" />
                    {deleting ? "删除中..." : "删除"}
                  </Button>
                </div>
              </section>

              <section className="rounded-[28px] border border-gray-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-base font-bold text-gray-900">装车内容</div>
                    <div className="mt-1 text-sm text-gray-500">
                      生成时间：{formatLoadingOrderDateTime(order.createdAt)}
                    </div>
                  </div>
                  <div className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">
                    {order.listNameSnapshot || "手录链路"}
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  {order.items.map((item) => (
                    <div key={item.id} className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-4">
                      <div className="text-base font-semibold text-gray-900">{item.productNameSnapshot}</div>
                      <div className="mt-1 text-sm text-gray-600">规格：{item.specSnapshot || "—"}</div>
                      <div className="mt-1 text-sm text-gray-500">
                        件支信息：{item.packCountPerUnit || item.warehouseSnapshot || "—"}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <span className="inline-flex rounded-full bg-red-50 px-3 py-1 text-sm font-semibold text-red-600">
                          {buildLoadingOrderQuantityText(item)}
                        </span>
                        <span className="inline-flex rounded-full bg-gray-900 px-3 py-1 text-sm font-semibold text-white">
                          {buildLoadingOrderWeightText(item)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <div className="hidden rounded-3xl border border-gray-200 bg-white p-5 shadow-sm md:block">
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
                  onClick={() => router.push(order ? `/favorites/delivery-orders/create?loadingOrderIds=${order.id}` : "/favorites/delivery-orders")}
                  className="h-8 shrink-0 rounded-full px-3 text-xs font-semibold sm:h-9 sm:px-4 sm:text-sm"
                >
                  生成发货单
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
                  {deleting ? "删除中..." : "删除"}
                </Button>
              </div>

              <div className="mt-5 border-t border-gray-100 pt-5">
                <div className="text-2xl font-bold text-gray-900">天津市钢信通装车单</div>
                <div className="mt-4 grid grid-cols-1 gap-3 text-sm md:grid-cols-2">
                  <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">合同号：{order.contractNoSnapshot || "—"}</div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">需方：{order.buyerNameSnapshot || "—"}</div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">
                    来源留货单：{order.holdOrderId ? `#${order.holdOrderId}` : "合同直达"}
                  </div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">来源清单：{order.listNameSnapshot || "—"}</div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">生成时间：{formatLoadingOrderDateTime(order.createdAt)}</div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">装货厂家：{order.factoryName}</div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">公司名称：{order.companyName || "—"}</div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">提货人：{order.pickupPerson || "—"}</div>
                  <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700 md:col-span-2">车号：{order.truckPlate || "—"}</div>
                </div>

                <div className="mt-5 space-y-3">
                  {order.items.map((item) => (
                    <div key={item.id} className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-4">
                      <div className="text-base font-semibold text-gray-900">{item.productNameSnapshot}</div>
                      <div className="mt-1 text-sm text-gray-600">规格：{item.specSnapshot || "—"}</div>
                      <div className="mt-1 text-sm text-gray-500">件支信息：{item.packCountPerUnit || item.warehouseSnapshot || "—"}</div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <span className="inline-flex rounded-full bg-red-50 px-3 py-1 text-sm font-semibold text-red-600">
                          {buildLoadingOrderQuantityText(item)}
                        </span>
                        <span className="inline-flex rounded-full bg-gray-900 px-3 py-1 text-sm font-semibold text-white">
                          {buildLoadingOrderWeightText(item)}
                        </span>
                      </div>
                      <div className="mt-3 text-sm text-gray-700">{buildLoadingOrderItemLine(item)}</div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 border-t border-dashed border-gray-200 pt-4">
                  <div className="space-y-2 rounded-2xl bg-gray-50 px-4 py-4 text-sm text-gray-700">
                    <div>共 {order.itemCount} 项</div>
                    <div>总重量：{formatWeight(order.totalWeightTon, "吨")}</div>
                    <div>装货地点：{order.factoryName}</div>
                  </div>
                </div>
              </div>
            </div>

            <LoadingOrderEditor order={order} onSaved={setOrder} />
          </div>
        )}
      </div>
    </main>
  );
}
