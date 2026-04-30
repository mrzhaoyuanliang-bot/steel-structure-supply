// src/app/(site)/favorites/inventory/[id]/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Loader2, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { formatDateTimeInShanghai } from "@/lib/date";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import type { InventoryDetail } from "@/types/inventory";

function buildInventoryListHref(payload: {
  contractId?: number | null;
  holdOrderId?: number | null;
}) {
  const query = new URLSearchParams();
  if (payload.contractId) query.set("contractId", String(payload.contractId));
  if (payload.holdOrderId) query.set("holdOrderId", String(payload.holdOrderId));
  const queryText = query.toString();
  return queryText ? `/favorites/inventory?${queryText}` : "/favorites/inventory";
}

function formatNumber(value: number | null | undefined, digits = 3) {
  if (value == null || !Number.isFinite(value)) return "-";
  return value.toFixed(digits).replace(/\.?0+$/, "");
}

function formatDate(value?: string | null) {
  return value ? formatDateTimeInShanghai(value) : "-";
}

function formatSourceLabel(sourceType: string) {
  if (sourceType === "hold_order") return "留货入库";
  if (sourceType === "inventory_conversion") return "规格转换";
  if (sourceType === "mixed_inventory") return "留货入库 + 规格转换";
  if (sourceType === "purchase_order") return "进货入库";
  return sourceType || "-";
}

function getInventorySummary(row: InventoryDetail) {
  const totalQuantity = row.sourceQuantity ?? row.quantity ?? 0;
  const availableQuantity = row.availableQuantity ?? row.quantity ?? 0;
  const occupiedQuantity = Math.max(0, totalQuantity - availableQuantity);

  return {
    totalQuantity,
    availableQuantity,
    occupiedQuantity,
  };
}

export default function InventoryDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [inventory, setInventory] = useState<InventoryDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [revertingConversionId, setRevertingConversionId] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    const run = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/inventory/${params.id}`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.inventory) {
          throw new Error(json?.msg || "库存加载失败");
        }

        if (!alive) return;
        setInventory(json.inventory as InventoryDetail);
      } catch (error) {
        if (!alive) return;
        toast.error(error instanceof Error ? error.message : "库存加载失败");
      } finally {
        if (alive) setLoading(false);
      }
    };

    void run();
    return () => {
      alive = false;
    };
  }, [params.id]);

  const summary = useMemo(() => (inventory ? getInventorySummary(inventory) : null), [inventory]);

  if (loading) {
    return (
      <main className="min-h-screen bg-[linear-gradient(180deg,#f8f8f6_0%,#f4f5f7_100%)] pb-16">
        <div className="gxt-container px-4 py-10 md:px-8">
          <div className="flex items-center justify-center gap-3 rounded-[28px] border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载库存详情...
          </div>
        </div>
      </main>
    );
  }

  if (!inventory || !summary) {
    return (
      <main className="min-h-screen bg-[linear-gradient(180deg,#f8f8f6_0%,#f4f5f7_100%)] pb-16">
        <div className="gxt-container px-4 py-10 md:px-8">
          <div className="rounded-[28px] border border-dashed border-gray-200 bg-white px-6 py-16 text-center text-sm text-gray-400 shadow-sm">
            未找到库存详情。
          </div>
        </div>
      </main>
    );
  }

  const loadingOrders = inventory.loadingOrders ?? [];

  const backHref = buildInventoryListHref({
    contractId: inventory.contractId,
    holdOrderId: inventory.holdOrderId,
  });

  const handleDelete = async () => {
    if (deleting) return;
    if (!window.confirm("确认撤销这条入库记录吗？撤销后不可恢复。")) return;

    try {
      setDeleting(true);
      const res = await fetch(`/api/inventory/${inventory.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "撤销入库失败");
      }
      toast.success("入库已撤销");
      router.push(backHref);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "撤销入库失败");
    } finally {
      setDeleting(false);
    }
  };

  const handleRevertConversion = async (conversionId: number) => {
    if (revertingConversionId) return;
    if (!window.confirm("确认撤销这条规格转换吗？撤销后会把数量回补到原始库存。")) return;

    try {
      setRevertingConversionId(conversionId);
      const res = await fetch(`/api/inventory/${inventory.id}?action=revert-conversion`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversionId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.inventory) {
        throw new Error(json?.msg || "撤销规格转换失败");
      }
      setInventory(json.inventory as InventoryDetail);
      toast.success("规格转换已撤销");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "撤销规格转换失败");
    } finally {
      setRevertingConversionId(null);
    }
  };

  const handleRevertIncomingConversion = async (params: {
    conversionId: number;
    sourceInventoryId: number;
  }) => {
    if (revertingConversionId) return;
    if (!window.confirm("确认撤销这条转入记录吗？撤销后会回退到来源库存。")) return;

    try {
      setRevertingConversionId(params.conversionId);
      const res = await fetch(
        `/api/inventory/${params.sourceInventoryId}?action=revert-conversion`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conversionId: params.conversionId }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "撤销转入记录失败");
      }

      const detailRes = await fetch(`/api/inventory/${inventory.id}`, {
        cache: "no-store",
      });
      const detailJson = await detailRes.json().catch(() => ({}));
      if (detailRes.ok && detailJson?.ok === true && detailJson?.inventory) {
        setInventory(detailJson.inventory as InventoryDetail);
      } else {
        router.refresh();
      }

      toast.success("转入记录已撤销");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "撤销转入记录失败");
    } finally {
      setRevertingConversionId(null);
    }
  };

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#f8f8f6_0%,#f4f5f7_100%)] pb-16">
      <div className="border-b border-gray-200 bg-white/90 backdrop-blur">
        <div className="gxt-container flex items-center justify-between px-4 py-6 md:px-8">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">库存详情</h1>
            <p className="mt-1 text-sm text-gray-500">
              详情页与列表页统一按总库存、已装占用、剩余可装口径展示。
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={() => router.push(backHref)}
              className="h-9 rounded-full border-gray-200 px-4 text-sm font-semibold"
            >
              <ChevronLeft className="mr-1.5 h-4 w-4" />
              返回库存列表
            </Button>
            <Button
              variant="outline"
              onClick={handleDelete}
              disabled={deleting}
              className="h-9 rounded-full border-red-200 px-4 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              <Trash2 className="mr-1.5 h-4 w-4" />
              {deleting ? "撤销中..." : "撤销入库"}
            </Button>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        <DocumentFlowSection docType="inventory" docId={inventory.id} className="mb-5" />

        <section className="rounded-[28px] border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-2xl font-extrabold tracking-tight text-gray-900">
                {inventory.productName}
              </div>
              <div className="mt-2 text-sm text-gray-500">
                批次 {inventory.inventoryBatchNo || `#${inventory.id}`} ·{" "}
                {formatSourceLabel(inventory.sourceType)}
              </div>
            </div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3 text-right">
              <div className="text-xs font-medium tracking-wide text-gray-400">剩余可装</div>
              <div className="mt-1 text-2xl font-black text-gray-900">
                {formatNumber(summary.availableQuantity)}
                <span className="ml-1 text-sm font-semibold text-gray-500">{inventory.unit}</span>
              </div>
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-gray-200 bg-gray-50/70 px-4 py-4">
              <div className="text-xs font-medium tracking-wide text-gray-400">总库存</div>
              <div className="mt-2 text-xl font-bold text-gray-900">
                {formatNumber(summary.totalQuantity)}
                <span className="ml-1 text-sm font-semibold text-gray-500">{inventory.unit}</span>
              </div>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-4">
              <div className="text-xs font-medium tracking-wide text-amber-500">已装占用</div>
              <div className="mt-2 text-xl font-bold text-amber-700">
                {formatNumber(summary.occupiedQuantity)}
                <span className="ml-1 text-sm font-semibold text-amber-500">{inventory.unit}</span>
              </div>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-4">
              <div className="text-xs font-medium tracking-wide text-emerald-500">剩余可装</div>
              <div className="mt-2 text-xl font-bold text-emerald-700">
                {formatNumber(summary.availableQuantity)}
                <span className="ml-1 text-sm font-semibold text-emerald-500">
                  {inventory.unit}
                </span>
              </div>
            </div>
          </div>
        </section>

        {loadingOrders.length > 0 && (
          <section className="mt-5 rounded-[28px] border border-amber-200 bg-amber-50/70 p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-base font-bold text-amber-900">装车占用记录</div>
                <div className="mt-1 text-sm text-amber-700">
                  这条库存已进入装车流程。如需撤销入库，请先处理下面的装车单。
                </div>
              </div>
              <div className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-amber-700">
                共 {loadingOrders.length} 张
              </div>
            </div>
            <div className="mt-4 grid gap-3">
              {loadingOrders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-100 bg-white px-4 py-4 text-sm"
                >
                  <div>
                    <div className="font-semibold text-gray-900">
                      装车单 #{order.id}
                      {order.contractNoSnapshot ? ` · ${order.contractNoSnapshot}` : ""}
                    </div>
                    <div className="mt-1 text-gray-500">
                      {order.factoryName || "-"} · {order.itemCount} 条明细
                      {order.totalWeightTon != null
                        ? ` · ${formatNumber(order.totalWeightTon)} 吨`
                        : ""}
                    </div>
                    <div className="mt-1 text-xs text-gray-400">{formatDate(order.createdAt)}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {order.isDelivered && order.deliveryOrderId ? (
                      <Link
                        href={`/favorites/delivery-orders/${order.deliveryOrderId}`}
                        className="inline-flex h-8 items-center rounded-full border border-orange-200 bg-orange-50 px-3 text-xs font-semibold text-orange-700 transition hover:bg-orange-100"
                      >
                        先处理发货单
                      </Link>
                    ) : null}
                    <Link
                      href={`/favorites/loading-orders/${order.id}`}
                      className="inline-flex h-8 items-center rounded-full border border-amber-200 bg-white px-3 text-xs font-semibold text-amber-700 transition hover:bg-amber-50"
                    >
                      查看装车单
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="mt-5 rounded-[28px] border border-gray-200 bg-white p-6 shadow-sm">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="text-xs font-medium tracking-wide text-gray-400">原始采购规格</div>
              <div className="mt-2 text-sm font-semibold text-gray-900">
                {inventory.originalSpec || "-"}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium tracking-wide text-gray-400">当前规格</div>
              <div className="mt-2 text-sm font-semibold text-gray-900">
                {inventory.currentSpec || "-"}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium tracking-wide text-gray-400">合同号</div>
              <div className="mt-2 text-sm font-semibold text-gray-900">
                {inventory.contractNoSnapshot || "-"}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium tracking-wide text-gray-400">客户</div>
              <div className="mt-2 text-sm font-semibold text-gray-900">
                {inventory.buyerNameSnapshot || "-"}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium tracking-wide text-gray-400">留货地点</div>
              <div className="mt-2 text-sm font-semibold text-gray-900">
                {inventory.holdFactoryName || "-"}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium tracking-wide text-gray-400">供应商</div>
              <div className="mt-2 text-sm font-semibold text-gray-900">
                {inventory.supplierNameSnapshot || "-"}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium tracking-wide text-gray-400">来源留货单</div>
              <div className="mt-2 text-sm font-semibold text-gray-900">
                {inventory.holdOrderId ? `#${inventory.holdOrderId}` : "-"}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium tracking-wide text-gray-400">更新时间</div>
              <div className="mt-2 text-sm font-semibold text-gray-900">
                {formatDate(inventory.updatedAt)}
              </div>
            </div>
          </div>
        </section>

        {(inventory.conversionsFrom.length > 0 || inventory.conversionsTo.length > 0) && (
          <section className="mt-5 rounded-[28px] border border-gray-200 bg-white p-6 shadow-sm">
            <div className="text-base font-bold text-gray-900">规格转换记录</div>
            <div className="mt-2 rounded-2xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              这条库存已经参与过规格转换。
              {inventory.conversionsFrom.length > 0
                ? " 如需撤销入库，请先在下方撤销“转出”记录，系统会先把数量回补到原始库存。"
                : " 当前库存是其他库存转换而来，如需回退，请到来源库存中撤销对应的转出记录。"}
            </div>
            <div className="mt-4 grid gap-3">
              {inventory.conversionsFrom.map((item) => (
                <div
                  key={`from-${item.id}`}
                  className="rounded-2xl border border-gray-200 bg-gray-50/70 px-4 py-4 text-sm"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-semibold text-gray-900">转出</div>
                    <Button
                      variant="outline"
                      onClick={() => void handleRevertConversion(item.id)}
                      disabled={revertingConversionId === item.id}
                      className="h-8 rounded-full border-amber-200 px-3 text-xs font-semibold text-amber-700 hover:bg-amber-50"
                    >
                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                      {revertingConversionId === item.id ? "撤销中..." : "撤销转换"}
                    </Button>
                  </div>
                  <div className="mt-1 text-gray-600">
                    {item.sourceSpec || "-"} → {item.targetSpec || "-"}，转换{" "}
                    {formatNumber(item.convertQuantity)}，损耗 {formatNumber(item.lossQuantity)}
                  </div>
                  <div className="mt-1 text-xs text-gray-400">{formatDate(item.createdAt)}</div>
                </div>
              ))}
              {inventory.conversionsTo.map((item) => (
                <div
                  key={`to-${item.id}`}
                  className="rounded-2xl border border-gray-200 bg-gray-50/70 px-4 py-4 text-sm"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-semibold text-gray-900">转入</div>
                    <Button
                      variant="outline"
                      onClick={() =>
                        void handleRevertIncomingConversion({
                          conversionId: item.id,
                          sourceInventoryId: item.fromInventoryId,
                        })
                      }
                      disabled={revertingConversionId === item.id}
                      className="h-8 rounded-full border-amber-200 px-3 text-xs font-semibold text-amber-700 hover:bg-amber-50"
                    >
                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                      {revertingConversionId === item.id ? "撤销中..." : "撤销转入"}
                    </Button>
                  </div>
                  <div className="mt-1 text-gray-600">
                    {item.sourceSpec || "-"} → {item.targetSpec || "-"}，转换{" "}
                    {formatNumber(item.convertQuantity)}，损耗 {formatNumber(item.lossQuantity)}
                  </div>
                  <div className="mt-1 text-xs text-gray-400">{formatDate(item.createdAt)}</div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
