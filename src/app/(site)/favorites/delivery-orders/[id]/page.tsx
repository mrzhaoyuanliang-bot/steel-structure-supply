// src/app/(site)/favorites/delivery-orders/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, Copy, Loader2, Trash2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import DeliveryOrderEditor from "@/components/favorites/DeliveryOrderEditor";
import { Button } from "@/components/ui/button";
import {
  buildDeliveryOrderCopyText,
  formatDeliveryOrderDateTime,
  formatShipmentLine,
  formatWeightTon,
} from "@/lib/delivery-order-format";
import type { DeliveryOrderDetail } from "@/types/delivery-order";

export default function DeliveryOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<DeliveryOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [copying, setCopying] = useState(false);
  const [creatingSettlement, setCreatingSettlement] = useState(false);
  const hasDriverName = Boolean(String(order?.driverName || "").trim());
  const hasDriverPhone = Boolean(String(order?.driverPhone || "").trim());
  const hasTruckPlate = Boolean(String(order?.truckPlate || "").trim());
  const hasConsigneeAddress = Boolean(String(order?.consigneeAddress || "").trim());

  const renderGroupTitle = (title: string) => (
    <div className="space-y-2">
      <div className="text-base font-semibold text-gray-900">{title}</div>
      <div className="border-b border-dashed border-gray-300" />
    </div>
  );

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
    if (!window.confirm("确认删除这张发货单吗？删除后不可恢复。")) return;

    try {
      setDeleting(true);
      const res = await fetch(`/api/delivery-orders/${order.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "删除失败");
      }

      toast.success("发货单已删除");
      router.push("/favorites/delivery-orders");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败");
    } finally {
      setDeleting(false);
    }
  };

  const handleCreateSettlement = async () => {
    if (!order || creatingSettlement) return;
    try {
      setCreatingSettlement(true);
      const res = await fetch("/api/settlement-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deliveryOrderId: order.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order?.id) {
        throw new Error(json?.msg || "生成结算单失败");
      }
      toast.success("结算单已生成");
      router.push(`/favorites/settlement-orders/${json.order.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "生成结算单失败");
    } finally {
      setCreatingSettlement(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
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
            <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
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
                  onClick={handleCreateSettlement}
                  disabled={creatingSettlement}
                  className="h-9 rounded-full px-4 text-sm font-semibold"
                >
                  {creatingSettlement ? "生成中..." : "生成结算单"}
                </Button>
                <Button
                  variant="outline"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="h-9 rounded-full border-red-200 px-4 text-sm font-semibold text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="mr-1.5 h-4 w-4" />
                  {deleting ? "删除中..." : "删除"}
                </Button>
              </div>

              <div className="mt-5 border-t border-gray-100 pt-5">
                <div className="text-2xl font-bold text-gray-900">天津市钢信通发货单</div>
                <div className="mt-2 text-lg font-semibold text-gray-700">单号：{order.deliveryNo}</div>

                <div className="mt-6 space-y-6">
                  <div className="space-y-3">
                    {renderGroupTitle("发货信息")}
                    <div className="space-y-3">
                      <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">
                        发货单位：天津市钢信通
                      </div>
                      <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">
                        发货时间：{formatDeliveryOrderDateTime(order.deliveryDate)}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {renderGroupTitle("收货信息")}
                    <div className="space-y-3">
                      <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">
                        收货人：{order.consigneeName}
                      </div>
                      <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">
                        收货电话：
                        <a
                          href={`tel:${order.consigneePhone}`}
                          className="ml-1 text-blue-600 underline-offset-2 hover:underline"
                        >
                          {order.consigneePhone}
                        </a>
                      </div>
                      {hasConsigneeAddress ? (
                        <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">
                          收货地址：{String(order.consigneeAddress || "").trim()}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="space-y-3">
                    {renderGroupTitle("运输信息")}
                    <div className="space-y-3">
                      {hasDriverName ? (
                        <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">
                          司机/车队：{String(order.driverName || "").trim()}
                        </div>
                      ) : null}
                      {hasDriverPhone ? (
                        <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">
                          司机电话：
                          <a
                            href={`tel:${order.driverPhone}`}
                            className="ml-1 text-blue-600 underline-offset-2 hover:underline"
                          >
                            {order.driverPhone}
                          </a>
                        </div>
                      ) : null}
                      {hasTruckPlate ? (
                        <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">
                          车号：{order.truckPlate}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="border-b border-dashed border-gray-300" />
                </div>

                <div className="mt-5 space-y-3">
                  {order.items.map((item, index) => (
                    <div key={item.id} className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-4">
                      <div className="text-base font-semibold text-gray-900">
                        {index + 1}. {item.productNameSnapshot} {item.specSnapshot || "—"}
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

                <div className="mt-5 rounded-2xl bg-gray-900 px-4 py-4 text-sm text-white">
                  总重量：{formatWeightTon(order.totalWeightTon)}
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
