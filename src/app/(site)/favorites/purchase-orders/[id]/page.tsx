// src/app/(site)/favorites/purchase-orders/[id]/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Loader2, PackagePlus, PencilLine, Plus, Trash2, X } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import { formatDateTimeInShanghai } from "@/lib/date";
import type { InventoryRow } from "@/types/inventory";
import type { PurchaseOrderDetail, PurchaseOrderItemDetail } from "@/types/purchase-order";

type PurchaseOrderResponse = {
  order: PurchaseOrderDetail;
  items: PurchaseOrderItemDetail[];
};

function formatPurchaseOrderStatus(status: string) {
  const normalized = String(status || "").trim().toUpperCase();
  if (normalized === "DRAFT") return "草稿";
  if (normalized === "CONFIRMED") return "已确认";
  if (normalized === "COMPLETED") return "已完成";
  if (normalized === "CANCELLED") return "已取消";
  return status || "—";
}

function formatDate(value: string) {
  return formatDateTimeInShanghai(value);
}

function buildInventoryListHref(order: PurchaseOrderDetail) {
  const query = new URLSearchParams();
  if (order.contractId) query.set("contractId", String(order.contractId));
  if (order.holdOrderId) query.set("holdOrderId", String(order.holdOrderId));
  const queryText = query.toString();
  return queryText ? `/favorites/inventory?${queryText}` : "/favorites/inventory";
}

function parseThickness(spec: string | null) {
  const text = String(spec || "").trim();
  if (!text) return "—";
  const matched = text.match(/[xX*×]([0-9]+(?:\.[0-9]+)?)/);
  return matched?.[1] || "—";
}

function formatAmount(value: number) {
  return Number.isFinite(value) ? value.toFixed(2).replace(/\.00$/, "") : "0";
}

function formatQuantity(value: number) {
  if (!Number.isFinite(value)) return "0";
  return value.toFixed(3).replace(/\.?0+$/, "");
}

function buildSourceLabel(item: PurchaseOrderItemDetail) {
  if (item.sourceInventoryId) return `库存 #${item.sourceInventoryId}`;
  if (item.sourceHoldOrderId) return `留货 #${item.sourceHoldOrderId}`;
  if (item.sourceContractId) return `合同 #${item.sourceContractId}`;
  return "—";
}

function formatSpecRelation(item: {
  spec?: string | null;
  originalSpec?: string | null;
  currentSpec?: string | null;
}) {
  const purchaseSpec = String(item.spec || "").trim();
  const originalSpec = String(item.originalSpec || "").trim();
  const currentSpec = String(item.currentSpec || "").trim();
  const sourceSpec = originalSpec || purchaseSpec;
  return {
    purchaseSpec: purchaseSpec || "—",
    sourceSpec: sourceSpec || "—",
    inventorySpec: currentSpec || "—",
    isConverted:
      Boolean(currentSpec) &&
      Boolean(sourceSpec) &&
      currentSpec !== sourceSpec,
  };
}

function calculateRowAmount(item: PurchaseOrderItemDetail) {
  return Number((item.settlementQuantity ?? item.quantity) || 0) * Number(item.unitPrice || 0);
}

function canDeleteRow(isEditing: boolean, rowCount: number) {
  return isEditing && rowCount > 1;
}

function mapResponse(json: PurchaseOrderResponse) {
  return {
    order: json.order,
    items:
      Array.isArray(json.items) && json.items.length > 0
        ? json.items
        : [
            {
              id: 0,
              purchaseOrderId: json.order.id,
              lineNo: 1,
              sourceInventoryId: json.order.inventoryId,
              sourceHoldOrderId: json.order.holdOrderId,
              sourceContractId: json.order.contractId,
              productName: json.order.productName || "—",
              productCategory: null,
              spec: json.order.spec,
              thickness: parseThickness(json.order.spec),
              width: null,
              length: null,
              quantity: json.order.quantity,
              settlementQuantity: json.order.quantity,
              unit: json.order.unit || null,
              weight: json.order.realWeight,
              pieceCount: null,
              unitPrice: json.order.unitPrice,
              taxMode: json.order.taxMode || "incl_tax",
              amount: json.order.totalAmount,
              originalSpec: json.order.spec,
              currentSpec: json.order.spec,
              isConvertedFromInventory: false,
              conversionId: null,
              remark: json.order.remark,
              sortOrder: 0,
              createdAt: json.order.createdAt,
              updatedAt: json.order.updatedAt,
            },
          ],
  };
}

function createBlankItem(order: PurchaseOrderDetail, nextLineNo: number): PurchaseOrderItemDetail {
  const tempId = -(Date.now() + nextLineNo);
  return {
    id: tempId,
    purchaseOrderId: order.id,
    lineNo: nextLineNo,
    sourceInventoryId: null,
    sourceHoldOrderId: order.holdOrderId,
    sourceContractId: order.contractId,
    productName: "",
    productCategory: null,
    spec: "",
    thickness: "",
    width: null,
    length: null,
    quantity: 0,
    settlementQuantity: 0,
    unit: order.unit || "吨",
    weight: null,
    pieceCount: null,
    unitPrice: null,
    taxMode: order.taxMode || "incl_tax",
    amount: 0,
    originalSpec: "",
    currentSpec: "",
    isConvertedFromInventory: false,
    conversionId: null,
    remark: null,
    sortOrder: nextLineNo - 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export default function PurchaseOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<PurchaseOrderDetail | null>(null);
  const [items, setItems] = useState<PurchaseOrderItemDetail[]>([]);
  const [draftItems, setDraftItems] = useState<PurchaseOrderItemDetail[]>([]);
  const [supplierNameSnapshot, setSupplierNameSnapshot] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [inventoryOptions, setInventoryOptions] = useState<InventoryRow[]>([]);
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [selectedInventoryIds, setSelectedInventoryIds] = useState<number[]>([]);
  const [importing, setImporting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadDetail = async () => {
    const res = await fetch(`/api/admin/purchase-orders/${params.id}`, { cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.ok === false || !json?.order) {
      throw new Error(json?.msg || "进货单加载失败");
    }
    const next = mapResponse(json as PurchaseOrderResponse);
    setOrder(next.order);
    setItems(next.items);
    setDraftItems(next.items);
    setSupplierNameSnapshot(next.order.supplierNameSnapshot || "");
  };

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true);
        await loadDetail();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "进货单加载失败");
      } finally {
        setLoading(false);
      }
    };

    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  const displayItems = isEditing ? draftItems : items;

  const summary = useMemo(() => {
    const totalQuantity = displayItems.reduce(
      (sum, item) => sum + Number((item.settlementQuantity ?? item.quantity) || 0),
      0
    );
    const totalAmount = displayItems.reduce((sum, item) => sum + calculateRowAmount(item), 0);
    return {
      totalQuantity,
      totalAmount,
    };
  }, [displayItems]);

  const importedInventoryIds = useMemo(
    () =>
      new Set(
        draftItems
          .map((item) => item.sourceInventoryId)
          .filter((id): id is number => id != null)
      ),
    [draftItems]
  );

  const syncResponse = (json: PurchaseOrderResponse) => {
    const next = mapResponse(json);
    setOrder(next.order);
    setItems(next.items);
    setDraftItems(next.items);
    setSupplierNameSnapshot(next.order.supplierNameSnapshot || "");
  };

  const handleRowChange = (
    rowId: number,
    field: keyof PurchaseOrderItemDetail,
    value: string | number | null
  ) => {
    setDraftItems((prev) =>
      prev.map((item) => {
        if (item.id !== rowId) return item;
        return {
          ...item,
          [field]: value,
        };
      })
    );
  };

  const handleAddBlankRow = () => {
    if (!order) return;
    setIsEditing(true);
    setDraftItems((prev) => [...prev, createBlankItem(order, prev.length + 1)]);
  };

  const handleDeleteRow = (rowId: number) => {
    setDraftItems((prev) =>
      prev
        .filter((item) => item.id !== rowId)
        .map((item, index) => ({ ...item, lineNo: index + 1, sortOrder: index }))
    );
  };

  const handleCancelEdit = () => {
    setDraftItems(items);
    setSupplierNameSnapshot(order?.supplierNameSnapshot || "");
    setIsEditing(false);
  };

  const handleSave = async () => {
    if (!order || saving) return;
    try {
      setSaving(true);
      const res = await fetch(`/api/admin/purchase-orders/${order.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierNameSnapshot: supplierNameSnapshot || null,
          status: order.status,
          items: draftItems.map((item, index) => ({
            id: item.id > 0 ? item.id : null,
            lineNo: index + 1,
            sourceInventoryId: item.sourceInventoryId,
            sourceHoldOrderId: item.sourceHoldOrderId,
            sourceContractId: item.sourceContractId,
            productName: item.productName,
            productCategory: item.productCategory,
            spec: item.spec,
            thickness: item.thickness,
            width: item.width,
            length: item.length,
            quantity: Number(item.quantity || 0),
            settlementQuantity: Number((item.settlementQuantity ?? item.quantity) || 0),
            unit: item.unit,
            weight: item.weight,
            pieceCount: item.pieceCount,
            unitPrice: item.unitPrice,
            taxMode: item.taxMode,
            originalSpec: item.originalSpec,
            currentSpec: item.currentSpec,
            isConvertedFromInventory: item.isConvertedFromInventory,
            conversionId: item.conversionId,
            remark: item.remark,
            sortOrder: index,
          })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "保存进货单失败");
      }
      syncResponse(json as PurchaseOrderResponse);
      setIsEditing(false);
      toast.success("进货单已保存");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存进货单失败");
    } finally {
      setSaving(false);
    }
  };

  const openImportModal = async () => {
    if (!order) return;
    try {
      setImportModalOpen(true);
      setInventoryLoading(true);
      const query = new URLSearchParams();
      if (order.holdOrderId) {
        query.set("holdOrderId", String(order.holdOrderId));
      } else if (order.contractId) {
        query.set("contractId", String(order.contractId));
      }
      const res = await fetch(`/api/admin/inventory?${query.toString()}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "获取库存列表失败");
      }
      setInventoryOptions(Array.isArray(json.rows) ? (json.rows as InventoryRow[]) : []);
      setSelectedInventoryIds([]);
    } catch (error) {
      setImportModalOpen(false);
      toast.error(error instanceof Error ? error.message : "获取库存列表失败");
    } finally {
      setInventoryLoading(false);
    }
  };

  const handleToggleInventory = (inventoryId: number) => {
    setSelectedInventoryIds((prev) =>
      prev.includes(inventoryId) ? prev.filter((id) => id !== inventoryId) : [...prev, inventoryId]
    );
  };

  const handleImportInventories = async () => {
    if (!order || selectedInventoryIds.length === 0) return;
    try {
      setImporting(true);
      const res = await fetch(`/api/admin/purchase-orders/${order.id}/import-inventory`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inventoryIds: selectedInventoryIds }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "导入库存失败");
      }
      syncResponse(json as PurchaseOrderResponse);
      setImportModalOpen(false);
      setIsEditing(true);
      toast.success("库存已导入进货明细");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "导入库存失败");
    } finally {
      setImporting(false);
    }
  };

  const handleDeletePurchaseOrder = async () => {
    if (!order || deleting) return;
    if (!window.confirm("确认删除这张进货单吗？仅草稿且没有付款/发票记录时允许删除。")) return;

    try {
      setDeleting(true);
      const res = await fetch(`/api/admin/purchase-orders/${order.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "删除进货单失败");
      }
      toast.success("进货单已删除");
      router.push("/favorites/loading-orders");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除进货单失败");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-gray-50 pb-16">
        <div className="gxt-container px-4 py-10 md:px-8">
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载进货单...
          </div>
        </div>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="min-h-screen bg-gray-50 pb-16">
        <div className="gxt-container px-4 py-10 md:px-8">
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center text-sm text-gray-400 shadow-sm">
            未找到进货单。
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container flex items-center justify-between px-4 py-6 md:px-8">
          <h1 className="text-3xl font-extrabold text-gray-900">进货单详情</h1>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={handleDeletePurchaseOrder}
              disabled={deleting}
              className="h-8 rounded-full border-red-200 px-3 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              <Trash2 className="mr-1 h-3 w-3" />
              {deleting ? "删除中..." : "删除进货单"}
            </Button>
            <Button
              variant="outline"
              onClick={() => router.back()}
              className="h-8 rounded-full px-3 text-xs font-semibold"
            >
              <ChevronLeft className="mr-1 h-3 w-3" />
              返回
            </Button>
          </div>
        </div>
      </div>

      <div className="gxt-container space-y-5 px-4 py-6 md:px-8">
        <DocumentFlowSection docType="purchase" docId={order.id} />

        <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-100 pb-5">
            <div className="min-w-0">
              <div className="text-xs uppercase tracking-[0.35em] text-gray-400">Purchase Order</div>
              <div className="mt-2 text-3xl font-black tracking-tight text-gray-900">
                {order.purchaseNo || "—"}
              </div>
              <div className="mt-2 text-sm text-gray-500">
                来源合同 {order.contractNoSnapshot || "—"} · 来源装车{" "}
                {order.sourceLoadingOrderId ? `#${order.sourceLoadingOrderId}` : "—"} · 来源库存{" "}
                {order.inventoryId ? `#${order.inventoryId}` : "—"}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-xs text-gray-500">更新时间</div>
                <div className="mt-1 text-sm font-semibold text-gray-900">
                  {formatDate(order.updatedAt)}
                </div>
              </div>
              <div className="rounded-full bg-gray-900 px-4 py-2 text-sm font-semibold text-white">
                {formatPurchaseOrderStatus(order.status)}
              </div>
            </div>
          </div>

          <div className="mt-5 grid gap-x-8 gap-y-4 md:grid-cols-2 xl:grid-cols-4">
            <div>
              <div className="text-xs text-gray-500">供应商</div>
              {isEditing ? (
                <input
                  value={supplierNameSnapshot}
                  onChange={(e) => setSupplierNameSnapshot(e.target.value)}
                  placeholder="供应商"
                  className="mt-1 h-10 w-full rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                />
              ) : (
                <div className="mt-1 text-base font-semibold text-gray-900">
                  {supplierNameSnapshot || "—"}
                </div>
              )}
            </div>
            <div>
              <div className="text-xs text-gray-500">进货单位</div>
              <div className="mt-1 text-base font-semibold text-gray-900">
                {displayItems[0]?.unit || order.unit || "—"}
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-500">当前明细数</div>
              <div className="mt-1 text-base font-semibold text-gray-900">{displayItems.length} 行</div>
            </div>
            <div>
              <div className="text-xs text-gray-500">汇总金额</div>
              <div className="mt-1 text-base font-semibold text-gray-900">
                {formatAmount(summary.totalAmount)} 元
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-500">来源装车单号</div>
              <div className="mt-1 text-base font-semibold text-gray-900">
                {order.sourceLoadingOrderId ? `LC${String(order.sourceLoadingOrderId).padStart(6, "0")}` : "—"}
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-500">来源合同号</div>
              <div className="mt-1 text-base font-semibold text-gray-900">
                {order.contractNoSnapshot || "—"}
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-500">来源库存号</div>
              <div className="mt-1 text-base font-semibold text-gray-900">
                {order.inventoryId ? `#${order.inventoryId}` : "—"}
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-500">汇总数量</div>
              <div className="mt-1 text-base font-semibold text-gray-900">
                {formatQuantity(summary.totalQuantity)} {displayItems[0]?.unit || ""}
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-500">来源留货</div>
              <div className="mt-1 text-base font-semibold text-gray-900">
                {order.holdOrderId ? `#${order.holdOrderId}` : "—"}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-base font-bold text-gray-900">进货明细表</div>
              <div className="mt-1 text-sm text-gray-500">
                一行代表一条进货明细，可按库存逐条导入并统一汇总。
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => void openImportModal()}
                className="h-9 rounded-full px-3 text-xs font-semibold"
              >
                <PackagePlus className="mr-1 h-3.5 w-3.5" />
                从库存导入
              </Button>
              <Button
                variant="outline"
                onClick={handleAddBlankRow}
                className="h-9 rounded-full px-3 text-xs font-semibold"
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                添加空白明细
              </Button>
              {!isEditing ? (
                <Button
                  variant="outline"
                  onClick={() => setIsEditing(true)}
                  className="h-9 rounded-full px-3 text-xs font-semibold"
                >
                  <PencilLine className="mr-1 h-3.5 w-3.5" />
                  编辑明细
                </Button>
              ) : null}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-gray-200">
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100/90 text-left text-sm text-slate-700">
                    <th className="border-b border-slate-200 px-3 py-3 font-semibold">行号</th>
                    <th className="border-b border-slate-200 px-3 py-3 font-semibold">产品</th>
                    <th className="border-b border-slate-200 px-3 py-3 font-semibold">规格</th>
                    <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">来源数量</th>
                    <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">结算数量</th>
                    <th className="border-b border-slate-200 px-3 py-3 text-center font-semibold">单位</th>
                    <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">单价</th>
                    <th className="border-b border-slate-200 px-3 py-3 text-center font-semibold">计税方式</th>
                    <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">金额</th>
                    <th className="border-b border-slate-200 px-3 py-3 font-semibold">来源</th>
                    <th className="border-b border-slate-200 px-3 py-3 font-semibold">备注</th>
                    <th className="border-b border-slate-200 px-3 py-3 text-center font-semibold">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {displayItems.map((item, index) => {
                    const amount = calculateRowAmount(item);
                    const showDelete = canDeleteRow(isEditing, displayItems.length);
                    return (
                      <tr
                        key={`${item.id}-${index}`}
                        className={`group border-b border-slate-100 text-gray-700 transition-colors hover:bg-slate-50 ${
                          isEditing ? "bg-amber-50/10" : "bg-white"
                        }`}
                      >
                        <td className="border-b border-slate-100 px-3 py-3 align-top text-center font-semibold text-gray-900">
                          {index + 1}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 align-top">
                          {isEditing ? (
                            <input
                              value={item.productName}
                              onChange={(e) => handleRowChange(item.id, "productName", e.target.value)}
                              className="h-10 w-36 rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                            />
                          ) : (
                            <div className="font-semibold text-gray-900">{item.productName || "—"}</div>
                          )}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 align-top">
                          {isEditing ? (
                            <div className="flex items-center gap-2">
                              <input
                                value={item.spec || ""}
                                onChange={(e) => handleRowChange(item.id, "spec", e.target.value)}
                                className="h-10 w-32 rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                              />
                              <input
                                value={item.thickness || ""}
                                onChange={(e) => handleRowChange(item.id, "thickness", e.target.value)}
                                placeholder="厚度"
                                className="h-10 w-20 rounded-xl border border-gray-200 px-3 text-center text-sm outline-none focus:border-gray-900"
                              />
                            </div>
                          ) : (
                            <div>
                              <div className="font-medium text-gray-900">
                                {formatSpecRelation(item).purchaseSpec}
                              </div>
                              {formatSpecRelation(item).isConverted ? (
                                <div className="mt-1 text-xs text-gray-500">
                                  库存现规格 {formatSpecRelation(item).inventorySpec}
                                </div>
                              ) : null}
                            </div>
                          )}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right align-top">
                          {isEditing ? (
                            <input
                              value={String(item.quantity ?? "")}
                              onChange={(e) => handleRowChange(item.id, "quantity", Number(e.target.value || 0))}
                              className="h-10 w-24 rounded-xl border border-gray-200 px-3 text-right text-sm outline-none focus:border-gray-900"
                            />
                          ) : (
                            <span className="font-semibold text-gray-900">
                              {item.quantity == null ? "—" : formatQuantity(Number(item.quantity))}
                            </span>
                          )}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right align-top">
                          {isEditing ? (
                            <input
                              value={String(item.settlementQuantity ?? item.quantity ?? "")}
                              onChange={(e) =>
                                handleRowChange(
                                  item.id,
                                  "settlementQuantity",
                                  Number(e.target.value || 0)
                                )
                              }
                              className="h-10 w-24 rounded-xl border border-gray-200 px-3 text-right text-sm outline-none focus:border-gray-900"
                            />
                          ) : (
                            <span className="font-semibold text-gray-900">
                              {item.settlementQuantity == null && item.quantity == null
                                ? "—"
                                : formatQuantity(Number(item.settlementQuantity ?? item.quantity))}
                            </span>
                          )}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-center align-top">
                          {isEditing ? (
                            <input
                              value={item.unit || ""}
                              onChange={(e) => handleRowChange(item.id, "unit", e.target.value)}
                              className="h-10 w-20 rounded-xl border border-gray-200 px-3 text-center text-sm outline-none focus:border-gray-900"
                            />
                          ) : (
                            item.unit || "—"
                          )}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right align-top">
                          {isEditing ? (
                            <input
                              value={String(item.unitPrice ?? "")}
                              onChange={(e) =>
                                handleRowChange(item.id, "unitPrice", Number(e.target.value || 0))
                              }
                              className="h-10 w-28 rounded-xl border border-gray-200 px-3 text-right text-sm outline-none focus:border-gray-900"
                            />
                          ) : (
                            <span className="font-semibold text-gray-900">
                              {item.unitPrice == null ? "—" : formatAmount(Number(item.unitPrice))}
                            </span>
                          )}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-center align-top">
                          {isEditing ? (
                            <select
                              value={item.taxMode || "incl_tax"}
                              onChange={(e) => handleRowChange(item.id, "taxMode", e.target.value)}
                              className="h-10 w-24 rounded-xl border border-gray-200 px-3 text-center text-sm outline-none focus:border-gray-900"
                            >
                              <option value="incl_tax">含税</option>
                              <option value="excl_tax">不含税</option>
                            </select>
                          ) : item.taxMode === "excl_tax" ? (
                            "不含税"
                          ) : (
                            "含税"
                          )}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right align-top">
                          <span className="text-lg font-black tracking-tight text-gray-900">
                            {formatAmount(amount)}
                          </span>
                          <span className="ml-1 text-sm font-semibold text-gray-500">元</span>
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 align-top text-gray-500">
                          {order.sourceLoadingOrderId ? (
                            <div className="text-xs text-gray-500">
                              来源装车 LC{String(order.sourceLoadingOrderId).padStart(6, "0")}
                            </div>
                          ) : null}
                          <div className={order.sourceLoadingOrderId ? "mt-1" : ""}>
                            {buildSourceLabel(item)}
                          </div>
                          {formatSpecRelation(item).sourceSpec !== "—" ? (
                            <div className="mt-1 text-xs text-gray-500">
                              原始采购规格 {formatSpecRelation(item).sourceSpec}
                            </div>
                          ) : null}
                          {Number((item.settlementQuantity ?? item.quantity) || 0) >
                          Number(item.quantity || 0) ? (
                            <div className="mt-1 text-xs text-amber-600">
                              加工增量{" "}
                              {formatQuantity(
                                Number((item.settlementQuantity ?? item.quantity) || 0) -
                                  Number(item.quantity || 0)
                              )}
                              {" "}
                              {item.unit || ""}
                            </div>
                          ) : null}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 align-top">
                          {isEditing ? (
                            <input
                              value={item.remark || ""}
                              onChange={(e) => handleRowChange(item.id, "remark", e.target.value)}
                              className="h-10 w-32 rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                            />
                          ) : (
                            item.remark || "—"
                          )}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-center align-top">
                          <div className="flex items-center justify-center gap-3 text-xs">
                            <button
                              type="button"
                              onClick={() => router.push(buildInventoryListHref(order))}
                              className="font-medium text-slate-500 transition hover:text-slate-900"
                            >
                              来源
                            </button>
                            {showDelete && (
                              <button
                                type="button"
                                onClick={() => handleDeleteRow(item.id)}
                                className="font-medium text-slate-400 transition hover:text-red-500"
                              >
                                删除
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-5 rounded-3xl border border-gray-200 bg-gray-50 px-5 py-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="lg:max-w-[320px]">
                <div className="text-sm font-semibold text-gray-900">汇总</div>
                <div className="mt-1 text-sm text-gray-500">
                  数量与金额自动汇总。
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-gray-100">
                  <div className="text-xs text-gray-500">总数量</div>
                  <div className="mt-2 text-2xl font-extrabold text-gray-900">
                    {formatQuantity(summary.totalQuantity)}
                    <span className="ml-1 text-base font-bold text-gray-600">
                      {displayItems[0]?.unit || ""}
                    </span>
                  </div>
                </div>
                <div className="rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-gray-100">
                  <div className="text-xs text-gray-500">总金额</div>
                  <div className="mt-2 text-3xl font-extrabold tracking-tight text-gray-900">
                    {formatAmount(summary.totalAmount)}
                    <span className="ml-1 text-base font-bold text-gray-600">元</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-gray-100 pt-5">
            <Button
              variant="outline"
              onClick={() => router.push(buildInventoryListHref(order))}
              className="h-10 rounded-2xl px-4 text-sm font-semibold"
            >
              返回库存
            </Button>
            {isEditing && (
              <Button
                variant="outline"
                onClick={handleCancelEdit}
                className="h-10 rounded-2xl px-4 text-sm font-semibold"
              >
                取消编辑
              </Button>
            )}
            <Button
              onClick={() => void handleSave()}
              disabled={saving}
              className="h-10 rounded-2xl px-5 text-sm font-semibold"
            >
              {saving ? "保存中..." : isEditing ? "保存修改" : "保存当前单据"}
            </Button>
          </div>
        </section>
      </div>

      {importModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-4xl rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
              <div>
                <div className="text-lg font-bold text-gray-900">从库存导入明细</div>
                <div className="mt-1 text-sm text-gray-500">一条库存生成一条进货明细，不扣减库存。</div>
              </div>
              <Button
                variant="ghost"
                onClick={() => setImportModalOpen(false)}
                className="h-9 w-9 rounded-full p-0"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto px-6 py-5">
              {inventoryLoading ? (
                <div className="flex items-center justify-center gap-3 py-16 text-sm text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  正在加载库存...
                </div>
              ) : inventoryOptions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-200 px-6 py-12 text-center text-sm text-gray-400">
                  当前没有可导入的库存。
                </div>
              ) : (
                <div className="space-y-3">
                  {inventoryOptions.map((inventory) => {
                    const disabled = importedInventoryIds.has(inventory.id);
                    return (
                      <label
                        key={inventory.id}
                        className={`flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-4 transition ${
                          disabled
                            ? "border-gray-100 bg-gray-50 text-gray-400"
                            : selectedInventoryIds.includes(inventory.id)
                              ? "border-gray-900 bg-gray-50"
                              : "border-gray-200 bg-white hover:border-gray-300"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedInventoryIds.includes(inventory.id)}
                          onChange={() => handleToggleInventory(inventory.id)}
                          disabled={disabled}
                          className="mt-1 h-4 w-4"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-3">
                            <div className="font-semibold text-gray-900">{inventory.productName}</div>
                            <div className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600">
                              {inventory.originalSpec || inventory.currentSpec || "—"}
                            </div>
                            <div className="text-sm text-gray-500">
                              可用：{inventory.availableQuantity ?? inventory.quantity} {inventory.unit}
                            </div>
                          </div>
                          {inventory.currentSpec && inventory.originalSpec && inventory.currentSpec !== inventory.originalSpec ? (
                            <div className="mt-2 text-xs text-gray-500">
                              库存现规格：{inventory.currentSpec}
                            </div>
                          ) : null}
                          <div className="mt-2 text-sm text-gray-500">
                            来源：{inventory.sourceType || "库存"} · 合同 {inventory.contractId ? `#${inventory.contractId}` : "—"} ·
                            留货 {inventory.holdOrderId ? `#${inventory.holdOrderId}` : "—"}
                          </div>
                        </div>
                        {disabled && (
                          <div className="rounded-full bg-gray-200 px-2.5 py-1 text-xs font-semibold text-gray-500">
                            已导入
                          </div>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-gray-100 px-6 py-4">
              <Button
                variant="outline"
                onClick={() => setImportModalOpen(false)}
                className="h-10 rounded-2xl px-4 text-sm font-semibold"
              >
                取消
              </Button>
              <Button
                onClick={() => void handleImportInventories()}
                disabled={importing || selectedInventoryIds.length === 0}
                className="h-10 rounded-2xl px-5 text-sm font-semibold"
              >
                {importing ? "导入中..." : "导入所选库存"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
