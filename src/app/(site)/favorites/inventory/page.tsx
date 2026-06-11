// src/app/(site)/favorites/inventory/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Loader2, PencilLine, RefreshCcw, Scale, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-hot-toast";
import { formatDateTimeInShanghai } from "@/lib/date";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import type { InventoryRow } from "@/types/inventory";

type EditState = {
  currentSpec: string;
  quantity: string;
};

type ConvertState = {
  targetSpec: string;
  convertQuantity: string;
  lossQuantity: string;
};

type ActiveModal = { type: "edit"; rowId: number } | { type: "convert"; rowId: number } | null;

function formatNumber(value: number | null | undefined, digits = 3) {
  if (value == null || !Number.isFinite(value)) return "-";
  return value.toFixed(digits).replace(/\.?0+$/, "");
}

function formatDate(value: string) {
  return formatDateTimeInShanghai(value);
}

function getInventorySummary(row: InventoryRow) {
  const totalQuantity = row.sourceQuantity ?? row.quantity ?? 0;
  const availableQuantity = row.availableQuantity ?? row.quantity ?? 0;
  const occupiedQuantity = Math.max(0, totalQuantity - availableQuantity);

  return {
    totalQuantity,
    availableQuantity,
    occupiedQuantity,
  };
}

function formatSourceLabel(sourceType: string) {
  if (sourceType === "hold_order") return "留货入库";
  if (sourceType === "inventory_conversion") return "规格转换";
  if (sourceType === "mixed_inventory") return "留货入库 + 规格转换";
  if (sourceType === "purchase_order") return "进货入库";
  if (sourceType === "general_stock") return "总库入库";
  return sourceType || "-";
}

function buildInventoryListHref(params: {
  contractId?: number | null;
  holdOrderId?: number | null;
}) {
  const query = new URLSearchParams();
  if (params.contractId) query.set("contractId", String(params.contractId));
  if (!params.contractId && params.holdOrderId) {
    query.set("holdOrderId", String(params.holdOrderId));
  }
  const queryText = query.toString();
  return queryText ? `/favorites/inventory?${queryText}` : "/favorites/inventory";
}

function buildRowActionLabel(row: InventoryRow) {
  if (row.purchaseOrderId) return "查看进货单";
  if (row.sourceType === "inventory_conversion") return "查看转换";
  return "查看详情";
}

function buildRowActionHref(row: InventoryRow) {
  if (row.purchaseOrderId) {
    return `/favorites/purchase-orders/${row.purchaseOrderId}`;
  }
  return `/favorites/inventory/${row.id}`;
}

function createEditState(row: InventoryRow): EditState {
  return {
    currentSpec: row.currentSpec || "",
    quantity: String(row.quantity ?? ""),
  };
}

function createConvertState(row: InventoryRow): ConvertState {
  return {
    targetSpec: "",
    convertQuantity: String(row.quantity ?? ""),
    lossQuantity: "0",
  };
}

export default function InventoryListPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const contractId = searchParams.get("contractId");
  const holdOrderId = searchParams.get("holdOrderId");
  const fromContractId = searchParams.get("fromContractId");
  const fromHoldOrderId = searchParams.get("fromHoldOrderId");
  const fromContractNo = searchParams.get("fromContractNo");

  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [convertingId, setConvertingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [editMap, setEditMap] = useState<Record<number, EditState>>({});
  const [convertMap, setConvertMap] = useState<Record<number, ConvertState>>({});

  const activeRow = useMemo(() => {
    if (!activeModal) return null;
    return rows.find((row) => row.id === activeModal.rowId) || null;
  }, [activeModal, rows]);

  const selectableRows = useMemo(
    () => rows.filter((row) => Number((row.availableQuantity ?? row.quantity) || 0) > 0),
    [rows]
  );
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const isGeneralInventoryView = !contractId && !holdOrderId;
  const enteredFromContract = isGeneralInventoryView && !!fromContractId;

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true);
        const query = new URLSearchParams();
        if (contractId) query.set("contractId", contractId);
        if (!contractId && holdOrderId) query.set("holdOrderId", holdOrderId);
        const res = await fetch(`/api/inventory?${query.toString()}`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !Array.isArray(json?.rows)) {
          throw new Error(json?.msg || "库存列表加载失败");
        }
        const nextRows = json.rows as InventoryRow[];
        setRows(nextRows);
        setSelectedIds((prev) =>
          prev.filter((id) =>
            nextRows.some(
              (row) => row.id === id && Number((row.availableQuantity ?? row.quantity) || 0) > 0
            )
          )
        );
        setEditMap(Object.fromEntries(nextRows.map((row) => [row.id, createEditState(row)])));
        setConvertMap(Object.fromEntries(nextRows.map((row) => [row.id, createConvertState(row)])));
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "库存列表加载失败");
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, [contractId, holdOrderId]);

  const reload = async () => {
    const query = new URLSearchParams();
    if (contractId) query.set("contractId", contractId);
    if (!contractId && holdOrderId) query.set("holdOrderId", holdOrderId);
    const res = await fetch(`/api/inventory?${query.toString()}`, { cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.ok === false || !Array.isArray(json?.rows)) {
      throw new Error(json?.msg || "库存列表加载失败");
    }
    const nextRows = json.rows as InventoryRow[];
    setRows(nextRows);
    setSelectedIds((prev) =>
      prev.filter((id) =>
        nextRows.some(
          (row) => row.id === id && Number((row.availableQuantity ?? row.quantity) || 0) > 0
        )
      )
    );
    setEditMap(Object.fromEntries(nextRows.map((row) => [row.id, createEditState(row)])));
    setConvertMap(Object.fromEntries(nextRows.map((row) => [row.id, createConvertState(row)])));
  };

  const openEditModal = (row: InventoryRow) => {
    setEditMap((prev) => ({ ...prev, [row.id]: prev[row.id] || createEditState(row) }));
    setActiveModal({ type: "edit", rowId: row.id });
  };

  const openConvertModal = (row: InventoryRow) => {
    setConvertMap((prev) => ({ ...prev, [row.id]: prev[row.id] || createConvertState(row) }));
    setActiveModal({ type: "convert", rowId: row.id });
  };

  const closeModal = () => {
    if (savingId || convertingId) return;
    setActiveModal(null);
  };

  const toggleRowSelection = (rowId: number) => {
    setSelectedIds((prev) =>
      prev.includes(rowId) ? prev.filter((id) => id !== rowId) : [...prev, rowId]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === selectableRows.length) {
      setSelectedIds([]);
      return;
    }
    setSelectedIds(selectableRows.map((row) => row.id));
  };

  const handleCreateLoadingOrder = (inventoryIds: number[]) => {
    const ids = Array.from(new Set(inventoryIds.filter((id) => Number.isInteger(id) && id > 0)));
    if (ids.length === 0) {
      toast.error("请先选择库存");
      return;
    }

    const selectedRows = rows.filter((row) => ids.includes(row.id));
    const contractIds = Array.from(
      new Set(
        selectedRows
          .map((row) => Number(row.contractId || 0))
          .filter((contractId) => Number.isInteger(contractId) && contractId > 0)
      )
    );
    if (contractIds.length > 1) {
      toast.error("总库存进入装车时，请按同一合同分批选择，不能跨合同混装");
      return;
    }

    router.push(`/favorites/loading-orders/create?inventoryIds=${ids.join(",")}`);
  };

  const handleSave = async (id: number) => {
    const form = editMap[id];
    if (!form) return;
    try {
      setSavingId(id);
      const res = await fetch(`/api/inventory/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentSpec: form.currentSpec,
          quantity: Number(form.quantity),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.inventory) {
        throw new Error(json?.msg || "保存库存失败");
      }
      toast.success("库存已更新");
      await reload();
      setActiveModal(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存库存失败");
    } finally {
      setSavingId(null);
    }
  };

  const handleConvert = async (id: number) => {
    const form = convertMap[id];
    if (!form) return;
    try {
      setConvertingId(id);
      const res = await fetch("/api/inventory/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inventoryId: id,
          targetSpec: form.targetSpec,
          convertQuantity: Number(form.convertQuantity),
          lossQuantity: Number(form.lossQuantity || 0),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.inventory?.id) {
        throw new Error(json?.msg || "规格转换失败");
      }
      toast.success("规格转换已完成");
      await reload();
      setActiveModal(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "规格转换失败");
    } finally {
      setConvertingId(null);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("确认撤销这条入库记录吗？撤销后不可恢复。")) return;
    try {
      setDeletingId(id);
      const res = await fetch(`/api/inventory/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "撤销入库失败");
      }
      toast.success("入库已撤销");
      await reload();
      if (activeModal?.rowId === id) {
        setActiveModal(null);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "撤销入库失败");
    } finally {
      setDeletingId(null);
    }
  };

  const globalLoadingHref = (() => {
    const query = new URLSearchParams();
    if (contractId) query.set("fromContractId", contractId);
    if (holdOrderId) query.set("fromHoldOrderId", holdOrderId);
    if (rows[0]?.contractNoSnapshot) query.set("fromContractNo", rows[0].contractNoSnapshot);
    const queryText = query.toString();
    return queryText ? `/favorites/inventory?${queryText}` : "/favorites/inventory";
  })();

  const backToScopedInventoryHref = buildInventoryListHref({
    contractId: fromContractId ? Number(fromContractId) : null,
    holdOrderId: fromHoldOrderId ? Number(fromHoldOrderId) : null,
  });

  if (loading) {
    return (
      <main className="min-h-screen bg-[linear-gradient(180deg,#f8f8f6_0%,#f4f5f7_100%)] pb-16">
        <div className="gxt-container px-4 py-10 md:px-8">
          <div className="flex items-center justify-center gap-3 rounded-[28px] border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载库存列表...
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#f8f8f6_0%,#f4f5f7_100%)] pb-16">
      <div className="border-b border-gray-200 bg-white/90 backdrop-blur">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">库存列表</h1>
              <p className="mt-1 text-sm text-gray-500">
                以列表方式集中管理库存。装车入口统一从库存进入，编辑与规格转换在弹层里完成。
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 md:hidden">
            {!isGeneralInventoryView ? (
              <Button
                asChild
                variant="outline"
                className="h-9 rounded-full border-gray-200 px-4 text-sm font-semibold"
              >
                <Link href={globalLoadingHref}>进入总库装车</Link>
              </Button>
            ) : null}
            {enteredFromContract ? (
              <Button
                asChild
                variant="outline"
                className="h-9 rounded-full border-gray-200 px-4 text-sm font-semibold"
              >
                <Link href={backToScopedInventoryHref}>返回本合同库存</Link>
              </Button>
            ) : null}
            <Button
              asChild
              variant="outline"
              className="h-9 rounded-full border-gray-200 px-4 text-sm font-semibold"
            >
              <Link href="/favorites/loading-orders">装车列表</Link>
            </Button>
            <Button
              variant="outline"
              onClick={() => router.back()}
              className="h-9 rounded-full border-gray-200 px-4 text-sm font-semibold"
            >
              <ChevronLeft className="mr-1.5 h-4 w-4" />
              返回
            </Button>
          </div>
          <div className="mt-4 hidden items-center gap-2 md:flex">
            {!isGeneralInventoryView ? (
              <Button
                asChild
                variant="outline"
                className="h-9 rounded-full border-gray-200 px-4 text-sm font-semibold"
              >
                <Link href={globalLoadingHref}>进入总库装车</Link>
              </Button>
            ) : null}
            {enteredFromContract ? (
              <Button
                asChild
                variant="outline"
                className="h-9 rounded-full border-gray-200 px-4 text-sm font-semibold"
              >
                <Link href={backToScopedInventoryHref}>返回本合同库存</Link>
              </Button>
            ) : null}
            <Button
              asChild
              variant="outline"
              className="h-9 rounded-full border-gray-200 px-4 text-sm font-semibold"
            >
              <Link href="/favorites/loading-orders">装车列表</Link>
            </Button>
            <Button
              variant="outline"
              onClick={() => router.back()}
              className="h-9 rounded-full border-gray-200 px-4 text-sm font-semibold"
            >
              <ChevronLeft className="mr-1.5 h-4 w-4" />
              返回
            </Button>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        {enteredFromContract ? (
          <div className="mb-5 rounded-[28px] border border-sky-200 bg-sky-50 px-5 py-4 text-sm text-sky-800 shadow-sm">
            当前为总库装车模式。
            {fromContractNo
              ? ` 入口合同号：${fromContractNo}。`
              : fromContractId
                ? ` 入口合同 ID：${fromContractId}。`
                : ""}
            这里显示总库存口径下仍可发走的库存；已完结合同不会出现在总库存里，但合同维度库存页仍保留查询。
          </div>
        ) : null}

        {rows.length > 0 ? (
          <DocumentFlowSection docType="inventory" docId={rows[0]?.id} className="mb-5" />
        ) : null}

        {rows.length === 0 ? (
          <div className="rounded-[28px] border border-dashed border-gray-200 bg-white px-6 py-16 text-center text-sm text-gray-400 shadow-sm">
            暂无库存记录。
          </div>
        ) : (
          <section className="overflow-hidden rounded-[28px] border border-gray-200 bg-white shadow-sm">
            <div className="hidden items-center justify-between border-b border-gray-100 px-5 py-4 md:flex">
              <div className="text-sm font-semibold text-gray-800">
                当前共 <span className="font-extrabold text-gray-900">{rows.length}</span> 条库存
              </div>
              <div className="flex items-center gap-3">
                <div className="text-xs text-gray-500">编辑与规格转换统一在右侧处理</div>
                <Button
                  onClick={() => handleCreateLoadingOrder(selectedIds)}
                  disabled={selectedIds.length === 0}
                  className="h-9 rounded-full px-4 text-sm font-semibold"
                >
                  所选进入装车
                </Button>
              </div>
            </div>
            <div className="border-b border-gray-100 px-4 py-3 md:hidden">
              <div className="flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-gray-800">
                  当前共 <span className="font-extrabold text-gray-900">{rows.length}</span> 条库存
                </div>
                <Button
                  onClick={() => handleCreateLoadingOrder(selectedIds)}
                  disabled={selectedIds.length === 0}
                  className="h-8 rounded-full px-3 text-xs font-semibold"
                >
                  所选进入装车
                </Button>
              </div>
              <div className="mt-2 flex items-center gap-4 text-xs text-gray-500">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={
                      selectableRows.length > 0 && selectedIds.length === selectableRows.length
                    }
                    onChange={toggleSelectAll}
                    className="h-4 w-4"
                    aria-label="全选库存"
                  />
                  全选可装项
                </label>
              </div>
            </div>

            <div className="md:hidden space-y-3 p-3">
              {rows.map((row) => {
                const summary = getInventorySummary(row);
                return (
                  <article
                    key={row.id}
                    className="rounded-2xl border border-gray-200 bg-white p-3 shadow-[0_1px_0_rgba(15,23,42,0.03)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <label className="inline-flex items-start gap-2">
                        <input
                          type="checkbox"
                          checked={selectedSet.has(row.id)}
                          onChange={() => toggleRowSelection(row.id)}
                          disabled={summary.availableQuantity <= 0}
                          className="mt-0.5 h-4 w-4"
                          aria-label={`选择库存${row.id}`}
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-gray-900">
                            {row.productName}
                          </span>
                          <span className="mt-0.5 block text-xs text-gray-500">
                            当前库存 {row.currentSpec || "-"}
                          </span>
                          <span className="block text-xs text-gray-500">
                            原始采购规格 {row.originalSpec || "-"}
                          </span>
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleDelete(row.id)}
                        disabled={deletingId === row.id}
                        className="inline-flex items-center text-xs font-medium text-red-500 transition hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        {deletingId === row.id ? "撤销中" : "撤销"}
                      </button>
                    </div>

                    <div className="mt-3 rounded-xl bg-gray-50 p-3 text-xs">
                      <div className="text-gray-600">{formatSourceLabel(row.sourceType)}</div>
                      {row.contractNoSnapshot ? (
                        <div className="mt-1 text-gray-500">
                          合同号 {row.contractNoSnapshot}
                          {row.buyerNameSnapshot ? ` · ${row.buyerNameSnapshot}` : ""}
                        </div>
                      ) : null}
                      <div className="mt-1 text-gray-500">
                        批次 {row.inventoryBatchNo || `#${row.id}`}
                      </div>
                      <div className="mt-1 text-gray-500">更新于 {formatDate(row.updatedAt)}</div>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl border border-gray-200 bg-white px-2 py-2">
                        <div className="text-[11px] text-gray-500">总库存</div>
                        <div className="mt-1 text-sm font-semibold text-gray-900">
                          {formatNumber(summary.totalQuantity)}
                          <span className="ml-1 text-[11px] text-gray-500">{row.unit}</span>
                        </div>
                      </div>
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-2 py-2">
                        <div className="text-[11px] text-amber-600">已装占用</div>
                        <div className="mt-1 text-sm font-semibold text-amber-700">
                          {formatNumber(summary.occupiedQuantity)}
                          <span className="ml-1 text-[11px] text-amber-600">{row.unit}</span>
                        </div>
                      </div>
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-2 py-2">
                        <div className="text-[11px] text-emerald-600">剩余可装</div>
                        <div className="mt-1 text-sm font-extrabold text-emerald-700">
                          {formatNumber(summary.availableQuantity)}
                          <span className="ml-1 text-[11px] text-emerald-600">{row.unit}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleCreateLoadingOrder([row.id])}
                        disabled={summary.availableQuantity <= 0}
                        className="inline-flex h-9 items-center justify-center rounded-xl border border-gray-900 bg-gray-900 px-3 text-xs font-semibold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400"
                      >
                        进入装车
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(row)}
                        className="inline-flex h-9 items-center justify-center rounded-xl border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 transition hover:border-gray-900 hover:text-gray-900"
                      >
                        <PencilLine className="mr-1 h-3.5 w-3.5" />
                        编辑库存
                      </button>
                      <button
                        type="button"
                        onClick={() => openConvertModal(row)}
                        className="inline-flex h-9 items-center justify-center rounded-xl border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 transition hover:border-gray-900 hover:text-gray-900"
                      >
                        <Scale className="mr-1 h-3.5 w-3.5" />
                        规格转换
                      </button>
                      <Link
                        href={buildRowActionHref(row)}
                        className="inline-flex h-9 items-center justify-center rounded-xl border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 transition hover:border-gray-900 hover:text-gray-900"
                      >
                        {buildRowActionLabel(row)}
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full text-sm">
                <thead className="bg-[linear-gradient(180deg,#fafaf9_0%,#f3f4f6_100%)] text-left text-gray-500">
                  <tr>
                    <th className="px-5 py-4 font-medium">
                      <input
                        type="checkbox"
                        checked={
                          selectableRows.length > 0 && selectedIds.length === selectableRows.length
                        }
                        onChange={toggleSelectAll}
                        className="h-4 w-4"
                        aria-label="全选库存"
                      />
                    </th>
                    <th className="px-5 py-4 font-medium">品种 / 规格</th>
                    <th className="px-5 py-4 font-medium">来源信息</th>
                    <th className="px-5 py-4 text-right font-medium">库存数量</th>
                    <th className="px-5 py-4 font-medium text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) =>
                    (() => {
                      const summary = getInventorySummary(row);
                      return (
                        <tr
                          key={row.id}
                          className="border-t border-gray-100 text-gray-700 transition-colors hover:bg-gray-50"
                        >
                          <td className="px-5 py-4">
                            <input
                              type="checkbox"
                              checked={selectedSet.has(row.id)}
                              onChange={() => toggleRowSelection(row.id)}
                              disabled={summary.availableQuantity <= 0}
                              className="h-4 w-4"
                              aria-label={`选择库存${row.id}`}
                            />
                          </td>
                          <td className="px-5 py-4">
                            <div className="font-semibold text-gray-900">{row.productName}</div>
                            <div className="mt-1 text-xs text-gray-500">
                              原始采购规格 {row.originalSpec || "-"}
                            </div>
                            <div className="mt-1 text-xs font-medium text-gray-700">
                              当前库存 {row.currentSpec || "-"}
                            </div>
                          </td>
                          <td className="px-5 py-4">
                            <div className="text-sm font-medium text-gray-700">
                              {formatSourceLabel(row.sourceType)}
                            </div>
                            {row.contractNoSnapshot ? (
                              <div className="mt-1 text-xs text-gray-500">
                                合同号 {row.contractNoSnapshot}
                                {row.buyerNameSnapshot ? ` · ${row.buyerNameSnapshot}` : ""}
                              </div>
                            ) : null}
                            <div className="mt-1 text-xs text-gray-500">
                              批次 {row.inventoryBatchNo || `#${row.id}`}
                            </div>
                            <div className="mt-1 text-xs text-gray-500">
                              更新于 {formatDate(row.updatedAt)}
                            </div>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <div className="text-sm text-gray-500">
                              总库存
                              <span className="ml-2 font-semibold text-gray-900">
                                {formatNumber(summary.totalQuantity)}
                                <span className="ml-1 text-xs text-gray-500">{row.unit}</span>
                              </span>
                            </div>
                            <div className="mt-1 text-sm text-amber-600">
                              已装占用
                              <span className="ml-2 font-semibold">
                                {formatNumber(summary.occupiedQuantity)}
                                <span className="ml-1 text-xs text-amber-500">{row.unit}</span>
                              </span>
                            </div>
                            <div className="mt-1 text-lg font-extrabold tracking-tight text-gray-900">
                              剩余可装
                              <span className="ml-2">
                                {formatNumber(summary.availableQuantity)}
                                <span className="ml-1 text-sm font-semibold text-gray-500">
                                  {row.unit}
                                </span>
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-4">
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => handleCreateLoadingOrder([row.id])}
                                disabled={summary.availableQuantity <= 0}
                                className="inline-flex h-9 items-center rounded-full border border-gray-900 bg-gray-900 px-3 text-sm font-semibold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400"
                              >
                                进入装车
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(row)}
                                className="inline-flex h-9 items-center rounded-full border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-700 transition hover:border-gray-900 hover:text-gray-900"
                              >
                                <PencilLine className="mr-1.5 h-4 w-4" />
                                编辑库存
                              </button>
                              <button
                                type="button"
                                onClick={() => openConvertModal(row)}
                                className="inline-flex h-9 items-center rounded-full border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-700 transition hover:border-gray-900 hover:text-gray-900"
                              >
                                <Scale className="mr-1.5 h-4 w-4" />
                                规格转换
                              </button>
                              <Link
                                href={buildRowActionHref(row)}
                                className="inline-flex h-9 items-center px-1 text-sm font-medium text-gray-500 transition hover:text-gray-900"
                              >
                                {buildRowActionLabel(row)}
                              </Link>
                            </div>
                            <div className="mt-2 flex justify-end">
                              <button
                                type="button"
                                onClick={() => void handleDelete(row.id)}
                                disabled={deletingId === row.id}
                                className="inline-flex items-center text-xs font-medium text-red-500 transition hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                <Trash2 className="mr-1 h-3.5 w-3.5" />
                                {deletingId === row.id ? "撤销中" : "撤销入库"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })()
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {activeModal && activeRow ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4 py-6 backdrop-blur-[2px]">
          <div className="w-full max-w-2xl rounded-[30px] border border-gray-200 bg-white shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
            <div className="flex items-start justify-between border-b border-gray-100 px-6 py-5">
              <div>
                <div className="text-xl font-bold text-gray-900">
                  {activeModal.type === "edit" ? "编辑库存" : "规格转换"}
                </div>
                <div className="mt-1 text-sm text-gray-500">
                  {activeRow.productName} / 当前规格 {activeRow.currentSpec || "—"}
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={savingId === activeRow.id || convertingId === activeRow.id}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 text-gray-500 transition hover:text-gray-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {activeModal.type === "edit" ? (
              <div className="px-6 py-6">
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="block">
                    <div className="mb-2 text-sm font-semibold text-gray-700">原始采购规格</div>
                    <div className="flex h-11 items-center rounded-2xl border border-gray-200 bg-gray-50 px-4 text-sm text-gray-500">
                      {activeRow.originalSpec || "-"}
                    </div>
                  </label>
                  <label className="block">
                    <div className="mb-2 text-sm font-semibold text-gray-700">单位</div>
                    <div className="flex h-11 items-center rounded-2xl border border-gray-200 bg-gray-50 px-4 text-sm text-gray-500">
                      {activeRow.unit}
                    </div>
                  </label>
                  <label className="block">
                    <div className="mb-2 text-sm font-semibold text-gray-700">当前库存规格</div>
                    <input
                      value={editMap[activeRow.id]?.currentSpec || ""}
                      onChange={(e) =>
                        setEditMap((prev) => ({
                          ...prev,
                          [activeRow.id]: {
                            ...(prev[activeRow.id] || createEditState(activeRow)),
                            currentSpec: e.target.value,
                          },
                        }))
                      }
                      className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
                    />
                  </label>
                  <label className="block">
                    <div className="mb-2 text-sm font-semibold text-gray-700">数量</div>
                    <input
                      value={editMap[activeRow.id]?.quantity || ""}
                      onChange={(e) =>
                        setEditMap((prev) => ({
                          ...prev,
                          [activeRow.id]: {
                            ...(prev[activeRow.id] || createEditState(activeRow)),
                            quantity: e.target.value,
                          },
                        }))
                      }
                      className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
                    />
                  </label>
                </div>

                <div className="mt-6 flex justify-end gap-3">
                  <Button
                    variant="outline"
                    onClick={closeModal}
                    className="h-10 rounded-full px-4 text-sm font-semibold"
                  >
                    取消
                  </Button>
                  <Button
                    onClick={() => void handleSave(activeRow.id)}
                    disabled={savingId === activeRow.id}
                    className="h-10 rounded-full px-5 text-sm font-semibold"
                  >
                    {savingId === activeRow.id ? (
                      <>
                        <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                        保存中...
                      </>
                    ) : (
                      "保存修改"
                    )}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="px-6 py-6">
                <div className="grid gap-4 md:grid-cols-3">
                  <label className="block md:col-span-3">
                    <div className="mb-2 text-sm font-semibold text-gray-700">目标规格</div>
                    <input
                      value={convertMap[activeRow.id]?.targetSpec || ""}
                      onChange={(e) =>
                        setConvertMap((prev) => ({
                          ...prev,
                          [activeRow.id]: {
                            ...(prev[activeRow.id] || createConvertState(activeRow)),
                            targetSpec: e.target.value,
                          },
                        }))
                      }
                      placeholder="例如 90*1.8"
                      className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
                    />
                  </label>
                  <label className="block">
                    <div className="mb-2 text-sm font-semibold text-gray-700">转换数量</div>
                    <input
                      value={convertMap[activeRow.id]?.convertQuantity || ""}
                      onChange={(e) =>
                        setConvertMap((prev) => ({
                          ...prev,
                          [activeRow.id]: {
                            ...(prev[activeRow.id] || createConvertState(activeRow)),
                            convertQuantity: e.target.value,
                          },
                        }))
                      }
                      className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
                    />
                  </label>
                  <label className="block">
                    <div className="mb-2 text-sm font-semibold text-gray-700">损耗数量</div>
                    <input
                      value={convertMap[activeRow.id]?.lossQuantity || ""}
                      onChange={(e) =>
                        setConvertMap((prev) => ({
                          ...prev,
                          [activeRow.id]: {
                            ...(prev[activeRow.id] || createConvertState(activeRow)),
                            lossQuantity: e.target.value,
                          },
                        }))
                      }
                      className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
                    />
                  </label>
                  <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-500">
                    当前可转换库存：
                    <span className="font-semibold text-gray-900">
                      {formatNumber(activeRow.quantity)}
                    </span>{" "}
                    {activeRow.unit}
                  </div>
                </div>

                <div className="mt-6 flex justify-end gap-3">
                  <Button
                    variant="outline"
                    onClick={closeModal}
                    className="h-10 rounded-full px-4 text-sm font-semibold"
                  >
                    取消
                  </Button>
                  <Button
                    onClick={() => void handleConvert(activeRow.id)}
                    disabled={convertingId === activeRow.id}
                    className="h-10 rounded-full px-5 text-sm font-semibold"
                  >
                    {convertingId === activeRow.id ? (
                      <>
                        <RefreshCcw className="mr-1.5 h-4 w-4 animate-spin" />
                        转换中...
                      </>
                    ) : (
                      "确认转换"
                    )}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </main>
  );
}
