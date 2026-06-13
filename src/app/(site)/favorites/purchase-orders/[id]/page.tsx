// src/app/(site)/favorites/purchase-orders/[id]/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, CreditCard, Loader2, PencilLine, Plus, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import { formatDateTimeInShanghai } from "@/lib/date";
import type { PurchaseOrderDetail, PurchaseOrderItemDetail } from "@/types/purchase-order";

type PurchaseOrderResponse = {
  order: PurchaseOrderDetail;
  items: PurchaseOrderItemDetail[];
};

const PURCHASE_ORDER_STATUS_OPTIONS = [
  { value: "DRAFT", label: "草稿" },
  { value: "CONFIRMED", label: "已确认" },
  { value: "COMPLETED", label: "已完成" },
  { value: "CANCELLED", label: "已取消" },
] as const;

function formatPurchaseOrderStatus(status: string) {
  const normalized = String(status || "")
    .trim()
    .toUpperCase();
  if (normalized === "DRAFT") return "草稿";
  if (normalized === "CONFIRMED") return "已确认";
  if (normalized === "COMPLETED") return "已完成";
  if (normalized === "CANCELLED") return "已取消";
  return status || "—";
}

function formatDate(value: string) {
  return formatDateTimeInShanghai(value);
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

function formatWeight(value: number | null | undefined) {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  return `${formatQuantity(Number(value))} 吨`;
}

function buildWeightInputMap(items: PurchaseOrderItemDetail[]) {
  return Object.fromEntries(
    items.map((item) => [item.id, item.weight == null ? "" : String(item.weight)])
  ) as Record<number, string>;
}

function toNullableNumberInput(value: string | number | null | undefined) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const normalized = text.replace(/[^\d.]/g, "");
  if (!normalized) return null;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function formatSourceQuantityInput(
  value: number | null | undefined,
  item: Pick<PurchaseOrderItemDetail, "unit">
) {
  if (value == null || !Number.isFinite(Number(value))) return "";
  return `${formatQuantity(Number(value))}${String(item.unit || "").trim()}`;
}

function getDisplaySourceQuantity(
  item: Pick<PurchaseOrderItemDetail, "quantity" | "unit" | "sourceQuantity" | "sourceUnit">
) {
  return {
    quantity: item.sourceQuantity ?? item.quantity,
    unit: item.sourceUnit || item.unit || null,
  };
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
    contractSpec: currentSpec || "—",
    isConverted: Boolean(currentSpec) && Boolean(sourceSpec) && currentSpec !== sourceSpec,
  };
}

function calculateRowAmount(item: PurchaseOrderItemDetail) {
  return Number(item.weight || 0) * Number(item.unitPrice || 0);
}

function mapResponse(json: PurchaseOrderResponse) {
  const applyDefaultRemark = (item: PurchaseOrderItemDetail) => ({
    ...item,
    remark: item.remark || json.order.remark || json.order.supplierNameSnapshot || "",
  });

  return {
    order: json.order,
    items:
      Array.isArray(json.items) && json.items.length > 0
        ? json.items.map(applyDefaultRemark)
        : [
            applyDefaultRemark({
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
              loadingPlace: json.order.loadingPlace,
              remark: json.order.remark,
              sortOrder: 0,
              createdAt: json.order.createdAt,
              updatedAt: json.order.updatedAt,
            }),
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
    loadingPlace: order.loadingPlace,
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
  const [statusValue, setStatusValue] = useState("DRAFT");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [weightInputMap, setWeightInputMap] = useState<Record<number, string>>({});
  const [relatedOrders, setRelatedOrders] = useState<PurchaseOrderDetail[]>([]);
  const [loadingRelatedOrders, setLoadingRelatedOrders] = useState(false);

  const loadDetail = async () => {
    const res = await fetch(`/api/purchase-orders/${params.id}`, { cache: "no-store" });
    if (res.status === 401) {
      throw new Error("NOT_AUTHENTICATED");
    }
    if (res.status === 403) {
      throw new Error("NO_PERMISSION");
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.ok === false || !json?.order) {
      throw new Error(json?.msg || "进货单加载失败");
    }
    const next = mapResponse(json as PurchaseOrderResponse);
    setOrder(next.order);
    setItems(next.items);
    setDraftItems(next.items);
    setWeightInputMap(buildWeightInputMap(next.items));
    setSupplierNameSnapshot(next.order.supplierNameSnapshot || "");
    setStatusValue(next.order.status || "DRAFT");
  };

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true);
        await loadDetail();
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (message === "NOT_AUTHENTICATED") {
          toast.error("请先登录后查看进货单");
          router.replace("/favorites");
          return;
        }
        if (message === "NO_PERMISSION") {
          toast.error("当前账号未开通库存链路");
          router.replace("/favorites");
          return;
        }
        toast.error(message || "进货单加载失败");
      } finally {
        setLoading(false);
      }
    };

    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  useEffect(() => {
    if (!order?.contractId) {
      setRelatedOrders([]);
      return;
    }

    let alive = true;
    const loadRelatedOrders = async () => {
      try {
        setLoadingRelatedOrders(true);
        const query = new URLSearchParams({ contractId: String(order.contractId) });
        const res = await fetch(`/api/purchase-orders?${query.toString()}`, {
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok || json?.ok === false || !Array.isArray(json?.items)) {
          throw new Error(json?.msg || "加载合同进货单失败");
        }
        setRelatedOrders(json.items as PurchaseOrderDetail[]);
      } catch (error) {
        if (!alive) return;
        setRelatedOrders([]);
        toast.error(error instanceof Error ? error.message : "加载合同进货单失败");
      } finally {
        if (alive) setLoadingRelatedOrders(false);
      }
    };

    void loadRelatedOrders();
    return () => {
      alive = false;
    };
  }, [order?.contractId]);

  const displayItems = isEditing ? draftItems : items;

  const summary = useMemo(() => {
    const totalQuantity = displayItems.reduce((sum, item) => {
      const source = getDisplaySourceQuantity(item);
      return sum + Number(source.quantity || 0);
    }, 0);
    const totalWeight = displayItems.reduce((sum, item) => sum + Number(item.weight || 0), 0);
    const totalAmount = displayItems.reduce((sum, item) => sum + calculateRowAmount(item), 0);
    return {
      totalQuantity,
      totalWeight,
      totalAmount,
    };
  }, [displayItems]);
  const isPurchasePaid = order?.paymentStatus === "PAID" || Number(order?.unpaidAmount || 0) <= 0;
  const paymentRecordsHref = order
    ? `/favorites/purchase-payment-records?purchaseOrderId=${order.id}`
    : "/favorites/purchase-payment-records";
  const otherRelatedOrders = order ? relatedOrders.filter((item) => item.id !== order.id) : [];
  const shouldShowRelatedOrders =
    Boolean(order?.contractId) && (loadingRelatedOrders || otherRelatedOrders.length > 0);

  const syncResponse = (json: PurchaseOrderResponse) => {
    const next = mapResponse(json);
    setOrder(next.order);
    setItems(next.items);
    setDraftItems(next.items);
    setWeightInputMap(buildWeightInputMap(next.items));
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

  const handleQuantityInputChange = (rowId: number, rawValue: string) => {
    const nextQuantity = toNullableNumberInput(rawValue);
    handleRowChange(rowId, "quantity", nextQuantity ?? 0);
    handleRowChange(rowId, "settlementQuantity", nextQuantity ?? 0);
  };

  const handleWeightInputChange = (rowId: number, rawValue: string) => {
    setWeightInputMap((prev) => ({ ...prev, [rowId]: rawValue }));
    handleRowChange(rowId, "weight", toNullableNumberInput(rawValue));
  };

  const handleAddBlankRow = () => {
    if (!order) return;
    setIsEditing(true);
    setDraftItems((prev) => {
      const nextItem = createBlankItem(order, prev.length + 1);
      setWeightInputMap((current) => ({ ...current, [nextItem.id]: "" }));
      return [...prev, nextItem];
    });
  };

  const handleCancelEdit = () => {
    setDraftItems(items);
    setWeightInputMap(buildWeightInputMap(items));
    setSupplierNameSnapshot(order?.supplierNameSnapshot || "");
    setStatusValue(order?.status || "DRAFT");
    setIsEditing(false);
  };

  const handleStatusChange = (value: string) => {
    setStatusValue(value);
    if (!isEditing) setIsEditing(true);
  };

  const handleSave = async () => {
    if (!order || saving) return;
    try {
      setSaving(true);
      const res = await fetch(`/api/purchase-orders/${order.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierNameSnapshot: supplierNameSnapshot || null,
          status: statusValue,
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
            settlementQuantity: Number(item.quantity || 0),
            unit: item.unit,
            weight: toNullableNumberInput(weightInputMap[item.id] ?? item.weight),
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

  const handleDeletePurchaseOrder = async () => {
    if (!order || deleting) return;
    if (!window.confirm("确认删除这张进货单吗？仅草稿且没有付款/发票记录时允许删除。")) return;

    try {
      setDeleting(true);
      const res = await fetch(`/api/purchase-orders/${order.id}`, {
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
    <main className="min-h-screen bg-gray-50 pb-28 md:pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <h1 className="text-3xl font-extrabold text-gray-900">进货单详情</h1>
        </div>
      </div>

      <div className="gxt-container space-y-5 px-4 py-6 md:px-8">
        <DocumentFlowSection docType="purchase" docId={order.id} />

        {shouldShowRelatedOrders ? (
          <section className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-base font-semibold text-gray-900">同合同其他进货单</div>
                <div className="mt-1 text-sm text-gray-500">
                  显示合同 {order.contractNoSnapshot || "—"} 下除当前单据外的其他进货单。
                </div>
              </div>
              <div className="text-sm font-semibold text-gray-400">
                共 {otherRelatedOrders.length} 张
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {loadingRelatedOrders ? (
                <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-sm text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  正在加载本合同进货单...
                </div>
              ) : otherRelatedOrders.length > 0 ? (
                otherRelatedOrders.map((item) => {
                  const content = (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-lg font-semibold text-gray-900">
                            {item.purchaseNo || `CG${String(item.id).padStart(6, "0")}`}
                          </span>
                          <span className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-600">
                            {formatPurchaseOrderStatus(item.status)}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600">
                          <span>供应商：{item.supplierNameSnapshot || "—"}</span>
                          <span>创建时间：{formatDate(item.createdAt)}</span>
                          <span>总重量：{formatWeight(item.realWeight)}</span>
                          <span>总金额：{formatAmount(item.totalAmount)} 元</span>
                        </div>
                      </div>
                      <div className="text-sm font-medium text-gray-500">查看详情</div>
                    </div>
                  );

                  return (
                    <Link
                      key={item.id}
                      href={`/favorites/purchase-orders/${item.id}`}
                      className="block rounded-2xl border border-gray-200 px-4 py-4 transition-colors hover:border-gray-300 hover:bg-gray-50"
                    >
                      {content}
                    </Link>
                  );
                })
              ) : (
                <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-400">
                  当前合同下暂无其他进货单。
                </div>
              )}
            </div>
          </section>
        ) : null}

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
          <div className="hidden flex-wrap gap-3 border-b border-slate-100 pb-5 md:flex">
            <Button
              variant="outline"
              onClick={() =>
                router.push(
                  isPurchasePaid
                    ? paymentRecordsHref
                    : `/favorites/purchase-payment-records/create?purchaseOrderId=${order.id}`
                )
              }
              className="h-10 rounded-full border-slate-200 bg-white px-4 text-sm font-semibold"
            >
              <CreditCard className="mr-1.5 h-4 w-4" />
              {isPurchasePaid ? "查看付款单" : "生成付款单"}
            </Button>
            {isEditing ? (
              <>
                <Button
                  variant="outline"
                  onClick={handleCancelEdit}
                  className="h-10 rounded-full border-slate-200 bg-white px-4 text-sm font-semibold"
                >
                  取消编辑
                </Button>
                <Button
                  onClick={() => void handleSave()}
                  disabled={saving}
                  className="h-10 rounded-full bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  {saving ? "保存中..." : "保存修改"}
                </Button>
              </>
            ) : (
              <Button
                variant="outline"
                onClick={() => setIsEditing(true)}
                className="h-10 rounded-full border-slate-200 bg-white px-4 text-sm font-semibold"
              >
                <PencilLine className="mr-1.5 h-4 w-4" />
                编辑单据
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => router.back()}
              className="h-10 rounded-full border-slate-200 bg-white px-4 text-sm font-semibold"
            >
              <ChevronLeft className="mr-1.5 h-4 w-4" />
              返回
            </Button>
            <Button
              variant="outline"
              onClick={handleDeletePurchaseOrder}
              disabled={deleting}
              className="h-10 rounded-full border-red-200 bg-white px-4 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              <Trash2 className="mr-1.5 h-4 w-4" />
              {deleting ? "删除中..." : "删除进货单"}
            </Button>
          </div>

          <div className="pt-0 md:pt-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[1.35rem] font-bold leading-tight text-slate-950 md:text-[1.55rem]">
                  天津市钢信通进货单
                </div>
                <div className="mt-2 break-all text-base font-semibold text-slate-700">
                  单号：{order.purchaseNo || "—"}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3">
                <div className="max-w-full rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700">
                  合同号：{order.contractNoSnapshot || "未关联合同"}
                </div>
                {isEditing ? (
                  <select
                    value={statusValue}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="h-11 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none focus:border-slate-900"
                  >
                    {PURCHASE_ORDER_STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700">
                    {formatPurchaseOrderStatus(statusValue)}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/60">
              <div className="grid grid-cols-2 gap-x-8 gap-y-4 px-5 py-4 lg:grid-cols-4">
                <div>
                  <div className="text-xs font-medium tracking-wide text-slate-500">供应商</div>
                  {isEditing ? (
                    <input
                      value={supplierNameSnapshot}
                      onChange={(e) => setSupplierNameSnapshot(e.target.value)}
                      placeholder="供应商"
                      className="mt-2 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-slate-900"
                    />
                  ) : (
                    <div className="mt-1 text-sm font-semibold text-slate-950">
                      {supplierNameSnapshot || "—"}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-xs font-medium tracking-wide text-slate-500">来源装车</div>
                  <div className="mt-1 text-sm font-semibold text-slate-950">
                    {order.sourceLoadingOrderId
                      ? `LC${String(order.sourceLoadingOrderId).padStart(6, "0")}`
                      : "—"}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium tracking-wide text-slate-500">
                    合同 / 留货
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-900">
                    {order.contractNoSnapshot || "—"}
                  </div>
                  <div className="mt-1 text-sm text-slate-500">
                    {order.holdOrderId ? `留货 #${order.holdOrderId}` : "未关联留货"}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium tracking-wide text-slate-500">
                    库存 / 计税方式
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-900">
                    {order.inventoryId ? `库存 #${order.inventoryId}` : "—"}
                  </div>
                  <div className="mt-1 text-sm text-slate-500">
                    {displayItems[0]?.taxMode === "excl_tax" ? "不含税" : "含税"}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-base font-bold text-slate-950">进货明细表</div>
            </div>
            <div className="hidden flex-wrap gap-2 md:flex">
              {isEditing ? (
                <Button
                  variant="outline"
                  onClick={handleAddBlankRow}
                  className="h-10 rounded-2xl border-slate-200 bg-white px-4 text-xs font-semibold"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  添加空白明细
                </Button>
              ) : null}
            </div>
            <div className="hidden w-full grid-cols-2 gap-2 md:hidden">
              {isEditing ? (
                <Button
                  variant="outline"
                  onClick={handleAddBlankRow}
                  className="h-10 rounded-xl border-slate-200 bg-white px-3 text-xs font-semibold"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  添加空白明细
                </Button>
              ) : (
                <div />
              )}
            </div>
          </div>

          <div className="space-y-3 md:hidden">
            {displayItems.map((item, index) => {
              const amount = calculateRowAmount(item);
              const sourceDisplay = getDisplaySourceQuantity(item);
              const specRelation = formatSpecRelation(item);
              return (
                <article
                  key={`mobile-${item.id}-${index}`}
                  className={`overflow-hidden rounded-2xl border border-slate-200 bg-white ${
                    isEditing ? "border-amber-200" : ""
                  }`}
                >
                  <div className="grid grid-cols-2 bg-slate-50">
                    <div className="min-w-0 px-4 py-3">
                      <div className="break-words text-sm font-bold leading-6 text-slate-900">
                        {index + 1}. {item.productName || "—"}
                      </div>
                    </div>
                    <div className="min-w-0 break-words px-4 py-3 text-left text-sm font-semibold leading-6 text-slate-500 [overflow-wrap:anywhere]">
                      <div>规格：{specRelation.purchaseSpec}</div>
                      {specRelation.isConverted ? (
                        <div className="mt-1 inline-flex max-w-full rounded-full bg-slate-100 px-2.5 py-1 text-[11px] leading-4 text-slate-500">
                          合同规格 {specRelation.contractSpec}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 border-t border-slate-100">
                    <label className="block">
                      {isEditing ? (
                        <div className="px-4 py-3">
                          <div className="mb-1 text-[11px] text-slate-500">留货数量</div>
                          <input
                            value={formatSourceQuantityInput(sourceDisplay.quantity, {
                              unit: sourceDisplay.unit,
                            })}
                            onChange={(e) => handleQuantityInputChange(item.id, e.target.value)}
                            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-right text-sm outline-none focus:border-slate-900"
                          />
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3 px-4 py-3">
                          <div className="shrink-0 text-[11px] text-slate-500">留货数量</div>
                          <div className="min-w-0 text-right text-sm font-semibold text-slate-500">
                            {sourceDisplay.quantity == null
                              ? "—"
                              : formatSourceQuantityInput(sourceDisplay.quantity, {
                                  unit: sourceDisplay.unit,
                                })}
                          </div>
                        </div>
                      )}
                    </label>

                    <label className="block">
                      {isEditing ? (
                        <div className="px-4 py-3">
                          <div className="mb-1 text-[11px] text-slate-500">重量</div>
                          <input
                            value={
                              weightInputMap[item.id] ??
                              (item.weight == null ? "" : String(item.weight))
                            }
                            onChange={(e) => handleWeightInputChange(item.id, e.target.value)}
                            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-right text-sm outline-none focus:border-slate-900"
                          />
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3 px-4 py-3">
                          <div className="shrink-0 text-[11px] text-slate-500">重量</div>
                          <div className="min-w-0 text-right text-sm font-semibold text-slate-950">
                            {formatWeight(item.weight)}
                          </div>
                        </div>
                      )}
                    </label>

                    <label className="block">
                      {isEditing ? (
                        <div className="px-4 py-3">
                          <div className="mb-1 text-[11px] text-slate-500">单价</div>
                          <input
                            value={String(item.unitPrice ?? "")}
                            onChange={(e) =>
                              handleRowChange(item.id, "unitPrice", Number(e.target.value || 0))
                            }
                            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-right text-sm outline-none focus:border-slate-900"
                          />
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3 px-4 py-3">
                          <div className="shrink-0 text-[11px] text-slate-500">单价</div>
                          <div className="min-w-0 text-right text-sm font-semibold text-slate-950">
                            {item.unitPrice == null ? "—" : formatAmount(Number(item.unitPrice))}
                          </div>
                        </div>
                      )}
                    </label>

                    <label className="block">
                      {isEditing ? (
                        <div className="px-4 py-3">
                          <div className="mb-1 text-[11px] text-slate-500">计税方式</div>
                          <select
                            value={item.taxMode || "incl_tax"}
                            onChange={(e) => handleRowChange(item.id, "taxMode", e.target.value)}
                            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-900"
                          >
                            <option value="incl_tax">含税</option>
                            <option value="excl_tax">不含税</option>
                          </select>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3 px-4 py-3">
                          <div className="shrink-0 text-[11px] text-slate-500">计税方式</div>
                          <div className="min-w-0 text-right text-sm font-semibold text-slate-700">
                            {item.taxMode === "excl_tax" ? "不含税" : "含税"}
                          </div>
                        </div>
                      )}
                    </label>

                    <div className="px-4 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="shrink-0 text-[11px] text-slate-500">金额</div>
                        <div className="min-w-0 text-right text-sm font-black tracking-tight text-slate-950">
                          {formatAmount(amount)}
                        </div>
                      </div>
                    </div>

                    <label className="block">
                      {isEditing ? (
                        <div className="px-4 py-3">
                          <div className="mb-1 text-[11px] text-slate-500">备注</div>
                          <input
                            value={item.remark || ""}
                            onChange={(e) => handleRowChange(item.id, "remark", e.target.value)}
                            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-900"
                          />
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3 px-4 py-3">
                          <div className="shrink-0 text-[11px] text-slate-500">备注</div>
                          <div className="min-w-0 break-words text-right text-sm font-semibold text-slate-700">
                            {item.remark || "—"}
                          </div>
                        </div>
                      )}
                    </label>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 md:block">
            <div className="overflow-x-auto">
              <table className="min-w-full table-fixed border-collapse text-[13px]">
                <colgroup>
                  <col className="w-[5%]" />
                  <col className="w-[14%]" />
                  <col className="w-[20%]" />
                  <col className="w-[10%]" />
                  <col className="w-[10%]" />
                  <col className="w-[9%]" />
                  <col className="w-[9%]" />
                  <col className="w-[13%]" />
                  <col className="w-[10%]" />
                </colgroup>
                <thead>
                  <tr className="bg-slate-100 text-left text-[13px] text-slate-700">
                    <th className="border-b border-slate-200 px-3 py-3 font-semibold">行号</th>
                    <th className="border-b border-slate-200 px-3 py-3 font-semibold">产品</th>
                    <th className="border-b border-slate-200 px-3 py-3 font-semibold">规格</th>
                    <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">
                      留货数量
                    </th>
                    <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">
                      重量
                    </th>
                    <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">
                      单价
                    </th>
                    <th className="border-b border-slate-200 px-3 py-3 text-center font-semibold">
                      计税方式
                    </th>
                    <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">
                      金额
                    </th>
                    <th className="border-b border-slate-200 px-3 py-3 font-semibold">备注</th>
                  </tr>
                </thead>
                <tbody>
                  {displayItems.map((item, index) => {
                    const amount = calculateRowAmount(item);
                    const sourceDisplay = getDisplaySourceQuantity(item);
                    return (
                      <tr
                        key={`${item.id}-${index}`}
                        className={`group border-b border-slate-100 text-slate-700 transition-colors hover:bg-slate-50/80 ${
                          isEditing ? "bg-amber-50/10" : "bg-white"
                        }`}
                      >
                        <td className="border-b border-slate-100 px-3 py-3 align-top text-center font-semibold text-slate-900">
                          {index + 1}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 align-top">
                          {isEditing ? (
                            <input
                              value={item.productName}
                              onChange={(e) =>
                                handleRowChange(item.id, "productName", e.target.value)
                              }
                              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-900"
                            />
                          ) : (
                            <div className="min-w-0">
                              <div className="break-words font-semibold leading-5 text-slate-950">
                                {item.productName || "—"}
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 align-top">
                          {isEditing ? (
                            <input
                              value={item.spec || ""}
                              onChange={(e) => handleRowChange(item.id, "spec", e.target.value)}
                              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-900"
                            />
                          ) : (
                            <div className="space-y-1.5">
                              <div className="break-words font-semibold leading-5 text-slate-900">
                                {formatSpecRelation(item).purchaseSpec}
                              </div>
                              {formatSpecRelation(item).isConverted ? (
                                <div className="inline-flex max-w-full rounded-full bg-slate-100 px-2.5 py-1 text-[12px] leading-4 text-slate-500">
                                  合同规格 {formatSpecRelation(item).contractSpec}
                                </div>
                              ) : null}
                            </div>
                          )}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right align-top">
                          {isEditing ? (
                            <input
                              value={formatSourceQuantityInput(sourceDisplay.quantity, {
                                unit: sourceDisplay.unit,
                              })}
                              onChange={(e) => handleQuantityInputChange(item.id, e.target.value)}
                              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-right text-sm outline-none focus:border-slate-900"
                            />
                          ) : (
                            <span className="font-medium text-slate-400">
                              {sourceDisplay.quantity == null
                                ? "—"
                                : formatSourceQuantityInput(sourceDisplay.quantity, {
                                    unit: sourceDisplay.unit,
                                  })}
                            </span>
                          )}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right align-top">
                          {isEditing ? (
                            <input
                              value={
                                weightInputMap[item.id] ??
                                (item.weight == null ? "" : String(item.weight))
                              }
                              onChange={(e) => handleWeightInputChange(item.id, e.target.value)}
                              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-right text-sm outline-none focus:border-slate-900"
                            />
                          ) : (
                            <span className="font-semibold text-slate-900">
                              {formatWeight(item.weight)}
                            </span>
                          )}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right align-top">
                          {isEditing ? (
                            <input
                              value={String(item.unitPrice ?? "")}
                              onChange={(e) =>
                                handleRowChange(item.id, "unitPrice", Number(e.target.value || 0))
                              }
                              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-right text-sm outline-none focus:border-slate-900"
                            />
                          ) : (
                            <span className="font-semibold text-slate-900">
                              {item.unitPrice == null ? "—" : formatAmount(Number(item.unitPrice))}
                            </span>
                          )}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-center align-top">
                          {isEditing ? (
                            <select
                              value={item.taxMode || "incl_tax"}
                              onChange={(e) => handleRowChange(item.id, "taxMode", e.target.value)}
                              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-center text-sm outline-none focus:border-slate-900"
                            >
                              <option value="incl_tax">含税</option>
                              <option value="excl_tax">不含税</option>
                            </select>
                          ) : item.taxMode === "excl_tax" ? (
                            <span className="text-slate-700">不含税</span>
                          ) : (
                            <span className="text-slate-700">含税</span>
                          )}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right align-top">
                          <span className="text-base font-black tracking-tight text-slate-950">
                            {formatAmount(amount)}
                          </span>
                          <span className="ml-1 text-xs font-semibold text-slate-500">元</span>
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 align-top">
                          {isEditing ? (
                            <input
                              value={item.remark || ""}
                              onChange={(e) => handleRowChange(item.id, "remark", e.target.value)}
                              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-900"
                            />
                          ) : (
                            <div className="break-words leading-5 text-slate-600">
                              {item.remark || "—"}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 md:hidden">
            <div className="space-y-3 px-4 py-4">
              <div>
                <div className="text-sm font-semibold text-slate-900">汇总</div>
                <div className="mt-1 text-xs text-slate-500">数量、重量与金额自动汇总。</div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-slate-200 bg-white px-3 py-3">
                  <div className="text-[11px] text-slate-500">总重量</div>
                  <div className="mt-1 text-xl font-black tracking-tight text-slate-950">
                    {formatQuantity(summary.totalWeight)}
                    <span className="ml-1 text-sm font-bold text-slate-500">吨</span>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-3 py-3">
                  <div className="text-[11px] text-slate-500">总金额</div>
                  <div className="mt-1 text-xl font-black tracking-tight text-slate-950">
                    {formatAmount(summary.totalAmount)}
                    <span className="ml-1 text-sm font-bold text-slate-500">元</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 hidden rounded-2xl border border-slate-200 bg-slate-50 md:block">
            <div className="grid gap-px bg-slate-200 lg:grid-cols-[1.1fr_1fr_1fr]">
              <div className="bg-white px-5 py-4">
                <div className="text-sm font-semibold text-slate-900">汇总</div>
                <div className="mt-1 text-xs text-slate-500">数量、重量与金额自动汇总。</div>
              </div>
              <div className="bg-white px-5 py-4">
                <div className="text-xs text-slate-500">总重量</div>
                <div className="mt-1 text-[1.45rem] font-black tracking-tight text-slate-950 md:text-[1.6rem]">
                  {formatQuantity(summary.totalWeight)}
                  <span className="ml-1 text-sm font-bold text-slate-500">吨</span>
                </div>
              </div>
              <div className="bg-white px-5 py-4">
                <div className="text-xs text-slate-500">总金额</div>
                <div className="mt-1 text-[1.5rem] font-black tracking-tight text-slate-950 md:text-[1.7rem]">
                  {formatAmount(summary.totalAmount)}
                  <span className="ml-1 text-sm font-bold text-slate-500">元</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 hidden rounded-2xl border border-slate-200 bg-white px-5 py-5 md:block">
            <div className="hidden flex-col gap-4 lg:flex-row lg:items-center lg:justify-between md:flex">
              <div className="text-sm text-slate-500">
                {isEditing ? "编辑完成后保存修改。" : "单据已保存，如需调整请先进入编辑。"}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3">
                <Button
                  variant="outline"
                  onClick={() =>
                    router.push(
                      isPurchasePaid
                        ? paymentRecordsHref
                        : `/favorites/purchase-payment-records/create?purchaseOrderId=${order.id}`
                    )
                  }
                  className="h-11 rounded-2xl border-slate-200 bg-white px-4 text-sm font-semibold"
                >
                  {isPurchasePaid ? "查看付款单" : "生成付款单"}
                </Button>
                {isEditing ? (
                  <Button
                    variant="outline"
                    onClick={handleCancelEdit}
                    className="h-11 rounded-2xl border-slate-200 bg-white px-4 text-sm font-semibold"
                  >
                    取消编辑
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => setIsEditing(true)}
                    className="h-11 rounded-2xl border-slate-200 bg-white px-4 text-sm font-semibold"
                  >
                    编辑单据
                  </Button>
                )}
                {isEditing ? (
                  <Button
                    onClick={() => void handleSave()}
                    disabled={saving}
                    className="h-11 rounded-2xl bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    {saving ? "保存中..." : "保存修改"}
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-40 rounded-t-[16px] border border-gray-200 bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] md:hidden">
        <div className="grid grid-cols-5 items-start gap-1">
          <button
            type="button"
            onClick={() =>
              router.push(
                isPurchasePaid
                  ? paymentRecordsHref
                  : `/favorites/purchase-payment-records/create?purchaseOrderId=${order.id}`
              )
            }
            className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950"
          >
            <CreditCard className="h-[22px] w-[22px]" />
            <span>{isPurchasePaid ? "付款单" : "付款"}</span>
          </button>
          <button
            type="button"
            onClick={handleAddBlankRow}
            className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950"
          >
            <Plus className="h-[22px] w-[22px]" />
            <span>加明细</span>
          </button>
          <button
            type="button"
            onClick={isEditing ? () => void handleSave() : () => setIsEditing(true)}
            disabled={isEditing && saving}
            className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950 disabled:text-gray-400"
          >
            {isEditing ? (
              <Save className="h-[22px] w-[22px]" />
            ) : (
              <PencilLine className="h-[22px] w-[22px]" />
            )}
            <span>{isEditing ? (saving ? "保存中" : "保存") : "编辑"}</span>
          </button>
          <button
            type="button"
            onClick={() => router.back()}
            className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950"
          >
            <ChevronLeft className="h-[22px] w-[22px]" />
            <span>返回</span>
          </button>
          <button
            type="button"
            onClick={isEditing ? handleCancelEdit : handleDeletePurchaseOrder}
            disabled={!isEditing && deleting}
            className={[
              "flex flex-col items-center gap-1.5 text-xs font-medium disabled:text-red-300",
              isEditing ? "text-gray-950" : "text-red-600",
            ].join(" ")}
          >
            {isEditing ? (
              <ChevronLeft className="h-[22px] w-[22px]" />
            ) : (
              <Trash2 className="h-[22px] w-[22px]" />
            )}
            <span>{isEditing ? "取消" : deleting ? "删除中" : "删除"}</span>
          </button>
        </div>
        <div className="mx-auto mt-3.5 h-1.5 w-32 rounded-full bg-black" />
      </div>
    </main>
  );
}
