// src/components/favorites/HoldOrderEditor.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, PencilLine, Plus, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import Modal from "@/components/product-detail/Modal";
import type { ContractDetail } from "@/types/contract";
import type { HoldOrderDetail } from "@/types/hold-order";

type HoldOrderEditorProps = {
  order: HoldOrderDetail;
  onSaved: (order: HoldOrderDetail) => void;
};

type DraftRow = {
  id: number | null;
  localId: string;
  productId: number | null;
  key: string;
  productNameSnapshot: string;
  productCategorySnapshot: string;
  originalSpecSnapshot: string;
  specSnapshot: string;
  quantityTon: string;
  quantityCase: string;
  quantityPiece: string;
  packCountPerUnit: string;
};

type ContractDetailResponse = {
  ok: boolean;
  order?: ContractDetail;
  heldItemKeys?: string[];
  heldItemUsages?: Array<{
    key: string;
    heldQuantityTon: number;
    heldQuantityCase: number;
    heldQuantityPiece: number;
  }>;
  msg?: string;
};

type SelectableContractItem = {
  id: number;
  key: string;
  productId: number | null;
  productName: string;
  spec: string | null;
  quantityTon: number;
  quantityCase: number;
  quantityPiece: number;
  heldQuantityTon: number;
  heldQuantityCase: number;
  heldQuantityPiece: number;
  remainingQuantityTon: number;
  remainingQuantityCase: number;
  remainingQuantityPiece: number;
  selected: boolean;
  disabled: boolean;
  status: "unheld" | "partial" | "completed" | "in_order";
};

function toText(value: number | null) {
  return value == null ? "" : String(value);
}

function normalizeNumberText(value: string) {
  const text = String(value || "").trim();
  if (!text) return "";
  const num = Number(text);
  return Number.isFinite(num) && num >= 0 ? text : "";
}

function parseContractItemDraft(quantityText?: string | null, weight?: number | null) {
  const weightValue = Number(weight);
  if (Number.isFinite(weightValue) && weightValue > 0) {
    return { tons: weightValue, cases: 0, pieces: 0 };
  }

  const text = String(quantityText || "").trim();
  const caseMatch = text.match(/([\d.]+)\s*件/);
  if (caseMatch) {
    return { tons: 0, cases: Number(caseMatch[1] || 0), pieces: 0 };
  }

  const pieceMatch = text.match(/([\d.]+)\s*支/);
  if (pieceMatch) {
    return { tons: 0, cases: 0, pieces: Number(pieceMatch[1] || 0) };
  }

  return { tons: 0, cases: 0, pieces: 0 };
}

function makeLocalId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createDraftRows(order: HoldOrderDetail): DraftRow[] {
  return order.items.map((item) => ({
    id: item.id,
    localId: makeLocalId(),
    productId: item.productId,
    key: item.key,
    productNameSnapshot: item.productNameSnapshot || "",
    productCategorySnapshot: item.productCategorySnapshot || "",
    originalSpecSnapshot: item.originalSpecSnapshot || "",
    specSnapshot: item.specSnapshot || "",
    quantityTon: toText(item.quantityTon),
    quantityCase: toText(item.quantityCase),
    quantityPiece: toText(item.quantityPiece),
    packCountPerUnit: item.packCountPerUnit || "",
  }));
}

function formatSummaryNumber(value: number) {
  if (!Number.isFinite(value)) return "0";
  return value.toFixed(3).replace(/\.?0+$/, "");
}

function formatRowQuantity(row: DraftRow) {
  const quantityTon = normalizeNumberText(row.quantityTon);
  if (quantityTon) return `${quantityTon}吨`;

  const quantityCase = normalizeNumberText(row.quantityCase);
  if (quantityCase) return `${quantityCase}件`;

  const quantityPiece = normalizeNumberText(row.quantityPiece);
  if (quantityPiece) return `${quantityPiece}支`;

  return "—";
}

export default function HoldOrderEditor({ order, onSaved }: HoldOrderEditorProps) {
  const isVoid = order.status === "VOID";
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectingContractItems, setSelectingContractItems] = useState(false);
  const [loadingContractItems, setLoadingContractItems] = useState(false);
  const [factoryName, setFactoryName] = useState(order.factoryName);
  const [supplierNameSnapshot, setSupplierNameSnapshot] = useState(
    order.supplierNameSnapshot || ""
  );
  const [remark, setRemark] = useState(order.remark || "");
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [contractItems, setContractItems] = useState<SelectableContractItem[]>([]);

  useEffect(() => {
    setFactoryName(order.factoryName);
    setSupplierNameSnapshot(order.supplierNameSnapshot || "");
    setRemark(order.remark || "");
    setRows(createDraftRows(order));
    setEditing(false);
  }, [order]);

  const summary = useMemo(() => {
    const totalTon = rows.reduce((sum, row) => sum + Number(row.quantityTon || 0), 0);
    const totalCase = rows.reduce((sum, row) => sum + Number(row.quantityCase || 0), 0);
    const totalPiece = rows.reduce((sum, row) => sum + Number(row.quantityPiece || 0), 0);
    return { totalTon, totalCase, totalPiece };
  }, [rows]);

  const updateRow = (localId: string, patch: Partial<DraftRow>) => {
    if (isVoid) return;
    setRows((prev) => prev.map((row) => (row.localId === localId ? { ...row, ...patch } : row)));
  };

  const addEmptyRow = () => {
    if (isVoid) return;
    setEditing(true);
    setRows((prev) => [
      ...prev,
      {
        id: null,
        localId: makeLocalId(),
        productId: null,
        key: "",
        productNameSnapshot: "",
        productCategorySnapshot: "",
        originalSpecSnapshot: "",
        specSnapshot: "",
        quantityTon: "",
        quantityCase: "",
        quantityPiece: "",
        packCountPerUnit: "",
      },
    ]);
  };

  const loadContractItems = async () => {
    if (isVoid) return;
    if (!order.contractOrderId) {
      addEmptyRow();
      return;
    }

    try {
      setLoadingContractItems(true);
      const res = await fetch(`/api/contracts/${order.contractOrderId}`, { cache: "no-store" });
      const json = (await res.json().catch(() => ({}))) as ContractDetailResponse;
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "合同明细加载失败");
      }

      const existingKeySet = new Set(
        rows.map((row) => String(row.key || "").trim()).filter(Boolean)
      );
      const heldItemKeySet = new Set(
        Array.isArray(json.heldItemKeys)
          ? json.heldItemKeys.map((item) => String(item || "").trim())
          : []
      );

      const nextItems = json.order.items.map((item) => {
        const itemKey = String(item.key || "").trim();
        const resolvedItemKey = itemKey || `contract-item-${item.id}`;
        const draft = parseContractItemDraft(item.quantityText, item.weight);
        const heldUsage = Array.isArray(json.heldItemUsages)
          ? json.heldItemUsages.find((usage) => String(usage.key || "").trim() === resolvedItemKey)
          : null;
        const heldQuantityTon = Number(heldUsage?.heldQuantityTon || 0);
        const heldQuantityCase = Number(heldUsage?.heldQuantityCase || 0);
        const heldQuantityPiece = Number(heldUsage?.heldQuantityPiece || 0);
        const remainingQuantityTon = Math.max(0, draft.tons - heldQuantityTon);
        const remainingQuantityCase = Math.max(0, draft.cases - heldQuantityCase);
        const remainingQuantityPiece = Math.max(0, draft.pieces - heldQuantityPiece);
        const inCurrentOrder = existingKeySet.has(resolvedItemKey);
        const completed =
          heldItemKeySet.has(resolvedItemKey) &&
          remainingQuantityTon <= 0 &&
          remainingQuantityCase <= 0 &&
          remainingQuantityPiece <= 0;
        const hasHeld = heldQuantityTon > 0 || heldQuantityCase > 0 || heldQuantityPiece > 0;
        const hasRemaining =
          remainingQuantityTon > 0 || remainingQuantityCase > 0 || remainingQuantityPiece > 0;
        const status: SelectableContractItem["status"] = inCurrentOrder
          ? "in_order"
          : completed
            ? "completed"
            : hasHeld && hasRemaining
              ? "partial"
              : "unheld";

        return {
          id: item.id,
          key: resolvedItemKey,
          productId: item.productId,
          productName: item.productName,
          spec: item.specDisplay || item.spec,
          quantityTon: draft.tons,
          quantityCase: draft.cases,
          quantityPiece: draft.pieces,
          heldQuantityTon,
          heldQuantityCase,
          heldQuantityPiece,
          remainingQuantityTon,
          remainingQuantityCase,
          remainingQuantityPiece,
          selected: false,
          disabled: inCurrentOrder || completed,
          status,
        };
      });

      setContractItems(nextItems);
      setSelectingContractItems(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "合同明细加载失败");
    } finally {
      setLoadingContractItems(false);
    }
  };

  const addRow = () => {
    void loadContractItems();
  };

  const removeRow = (localId: string) => {
    setRows((prev) => prev.filter((row) => row.localId !== localId));
  };

  const handleCancel = () => {
    setFactoryName(order.factoryName);
    setSupplierNameSnapshot(order.supplierNameSnapshot || "");
    setRemark(order.remark || "");
    setRows(createDraftRows(order));
    setEditing(false);
  };

  const toggleContractItem = (key: string) => {
    setContractItems((prev) =>
      prev.map((item) =>
        item.key === key && !item.disabled ? { ...item, selected: !item.selected } : item
      )
    );
  };

  const handleImportContractItems = () => {
    const selectedRows = contractItems.filter((item) => item.selected && !item.disabled);
    if (!selectedRows.length) {
      toast.error("请先勾选要追加的合同明细");
      return;
    }

    setEditing(true);
    setRows((prev) => [
      ...prev,
      ...selectedRows.map((item) => ({
        id: null,
        localId: makeLocalId(),
        productId: item.productId,
        key: item.key,
        productNameSnapshot: item.productName,
        productCategorySnapshot: item.productName,
        originalSpecSnapshot: item.spec || "",
        specSnapshot: item.spec || "",
        quantityTon:
          item.remainingQuantityTon > 0 ? formatSummaryNumber(item.remainingQuantityTon) : "",
        quantityCase:
          item.remainingQuantityCase > 0 ? formatSummaryNumber(item.remainingQuantityCase) : "",
        quantityPiece:
          item.remainingQuantityPiece > 0 ? formatSummaryNumber(item.remainingQuantityPiece) : "",
        packCountPerUnit: "",
      })),
    ]);
    setSelectingContractItems(false);
    setContractItems([]);
  };

  const handleSave = async () => {
    if (saving) return;
    if (!factoryName.trim()) {
      toast.error("留货地点不能为空");
      return;
    }

    const items = rows
      .map((row, index) => ({
        id: row.id,
        key: row.key.trim() || `hold-item-${order.id}-${index + 1}-${Date.now()}`,
        productId: row.productId,
        productNameSnapshot: row.productNameSnapshot.trim(),
        productCategorySnapshot:
          row.productCategorySnapshot.trim() || row.productNameSnapshot.trim() || null,
        originalSpecSnapshot: row.originalSpecSnapshot.trim() || row.specSnapshot.trim() || null,
        specSnapshot: row.specSnapshot.trim() || null,
        quantityTon: row.quantityTon ? Number(row.quantityTon) : null,
        quantityCase: row.quantityCase ? Number(row.quantityCase) : null,
        quantityPiece: row.quantityPiece ? Number(row.quantityPiece) : null,
        packCountPerUnit: row.packCountPerUnit.trim() || null,
      }))
      .filter(
        (row) =>
          row.productNameSnapshot &&
          (row.quantityTon != null || row.quantityCase != null || row.quantityPiece != null)
      );

    if (!items.length) {
      toast.error("请至少保留一条留货明细");
      return;
    }

    try {
      setSaving(true);
      const res = await fetch(`/api/hold-orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          factoryName: factoryName.trim(),
          supplierNameSnapshot: supplierNameSnapshot.trim() || null,
          remark: remark.trim() || null,
          items,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "保存失败");
      }

      toast.success("留货单已更新");
      setEditing(false);
      onSaved(json.order as HoldOrderDetail);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-[16px] border border-gray-200 bg-white p-4 shadow-sm md:rounded-3xl md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-base font-bold text-gray-950 md:text-gray-900">留货明细表</div>
          <div className="mt-1 text-sm text-gray-500">
            留货明细是库存的直接来源，一行代表一条独立留货记录。
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={addRow}
            disabled={isVoid}
            className="h-9 rounded-full px-3 text-xs font-semibold"
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            {loadingContractItems ? "加载明细..." : "新增明细"}
          </Button>
          {!editing ? (
            <Button
              variant="outline"
              onClick={() => setEditing(true)}
              disabled={isVoid}
              className="h-9 rounded-full px-3 text-xs font-semibold"
            >
              <PencilLine className="mr-1 h-3.5 w-3.5" />
              编辑明细
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={handleCancel}
              className="h-9 rounded-full px-3 text-xs font-semibold"
            >
              <X className="mr-1 h-3.5 w-3.5" />
              取消编辑
            </Button>
          )}
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <label className="block rounded-xl bg-gray-50 px-3 py-3 shadow-sm md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
          <div className="mb-1 text-xs text-gray-500">供应商</div>
          {editing ? (
            <input
              value={supplierNameSnapshot}
              onChange={(e) => setSupplierNameSnapshot(e.target.value)}
              className="h-10 w-full rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
            />
          ) : (
            <div className="min-h-7 px-0 py-1 text-sm font-semibold text-gray-950 md:min-h-10 md:border-b md:border-gray-100 md:px-1 md:py-2 md:font-normal md:text-gray-700">
              {supplierNameSnapshot || "—"}
            </div>
          )}
        </label>
        <label className="block rounded-xl bg-gray-50 px-3 py-3 shadow-sm md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
          <div className="mb-1 text-xs text-gray-500">留货地点</div>
          {editing ? (
            <input
              value={factoryName}
              onChange={(e) => setFactoryName(e.target.value)}
              className="h-10 w-full rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
            />
          ) : (
            <div className="min-h-7 px-0 py-1 text-sm font-semibold text-gray-950 md:min-h-10 md:border-b md:border-gray-100 md:px-1 md:py-2 md:font-normal md:text-gray-700">
              {factoryName || "—"}
            </div>
          )}
        </label>
        <label className="col-span-2 block rounded-xl bg-gray-50 px-3 py-3 shadow-sm md:col-span-1 md:rounded-none md:bg-transparent md:px-0 md:py-0 md:shadow-none">
          <div className="mb-1 text-xs text-gray-500">备注</div>
          {editing ? (
            <input
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder="可不填"
              className="h-10 w-full rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
            />
          ) : (
            <div className="min-h-7 px-0 py-1 text-sm font-semibold text-gray-950 md:min-h-10 md:border-b md:border-gray-100 md:px-1 md:py-2 md:font-normal md:text-gray-700">
              {remark || "—"}
            </div>
          )}
        </label>
      </div>

      <div className="space-y-3 md:hidden">
        {rows.map((row, index) => (
          <div
            key={`mobile-${row.localId}`}
            className="rounded-[14px] border border-gray-200 bg-white px-4 py-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-gray-400">No. {index + 1}</div>
                {editing ? (
                  <input
                    value={row.productNameSnapshot}
                    onChange={(e) =>
                      updateRow(row.localId, { productNameSnapshot: e.target.value })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-gray-200 px-3 text-base font-bold text-gray-950 outline-none focus:border-gray-900"
                  />
                ) : (
                  <div className="mt-1 text-base font-bold text-gray-950">
                    {row.productNameSnapshot || "—"}
                  </div>
                )}
              </div>
              {editing ? (
                <button
                  type="button"
                  onClick={() => removeRow(row.localId)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-red-500 active:bg-red-50"
                >
                  删除
                </button>
              ) : null}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="rounded-xl bg-gray-50 px-3 py-3">
                <div className="text-xs text-gray-500">合同规格</div>
                {editing ? (
                  <input
                    value={row.specSnapshot}
                    onChange={(e) => updateRow(row.localId, { specSnapshot: e.target.value })}
                    className="mt-1 h-9 w-full rounded-xl border border-gray-200 px-3 text-sm font-semibold outline-none focus:border-gray-900"
                  />
                ) : (
                  <div className="mt-1 text-sm font-semibold text-gray-950">
                    {row.specSnapshot || "—"}
                  </div>
                )}
              </label>

              <label className="rounded-xl bg-gray-50 px-3 py-3">
                <div className="text-xs text-gray-500">原始规格</div>
                {editing ? (
                  <input
                    value={row.originalSpecSnapshot}
                    onChange={(e) =>
                      updateRow(row.localId, { originalSpecSnapshot: e.target.value })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-gray-200 px-3 text-sm font-semibold outline-none focus:border-gray-900"
                  />
                ) : (
                  <div className="mt-1 text-sm font-semibold text-gray-950">
                    {row.originalSpecSnapshot || "—"}
                  </div>
                )}
              </label>

              <label className="rounded-xl bg-gray-50 px-3 py-3">
                <div className="text-xs text-gray-500">件支信息</div>
                {editing ? (
                  <input
                    value={row.packCountPerUnit}
                    onChange={(e) => updateRow(row.localId, { packCountPerUnit: e.target.value })}
                    placeholder="如：100支/件"
                    className="mt-1 h-9 w-full rounded-xl border border-gray-200 px-3 text-sm font-semibold outline-none focus:border-gray-900"
                  />
                ) : (
                  <div className="mt-1 text-sm font-semibold text-gray-950">
                    {row.packCountPerUnit || "—"}
                  </div>
                )}
              </label>

              <label className="rounded-xl bg-gray-950 px-3 py-3 text-white">
                <div className="text-xs text-gray-300">数量</div>
                {editing ? (
                  <input
                    value={row.quantityTon || row.quantityCase || row.quantityPiece}
                    onChange={(e) => {
                      const nextValue = normalizeNumberText(e.target.value);
                      if (row.quantityTon) {
                        updateRow(row.localId, { quantityTon: nextValue });
                        return;
                      }
                      if (row.quantityCase) {
                        updateRow(row.localId, { quantityCase: nextValue });
                        return;
                      }
                      updateRow(row.localId, { quantityPiece: nextValue });
                    }}
                    className="mt-1 h-9 w-full rounded-xl border border-gray-700 bg-gray-900 px-3 text-sm font-bold text-white outline-none focus:border-white"
                  />
                ) : (
                  <div className="mt-1 text-base font-bold">{formatRowQuantity(row)}</div>
                )}
              </label>
            </div>
          </div>
        ))}
      </div>

      <div className="hidden overflow-hidden rounded-2xl border border-gray-200 md:block">
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-sm">
            <thead>
              <tr className="bg-slate-100/90 text-left text-sm text-slate-700">
                <th className="border-b border-slate-200 px-3 py-3 text-center font-semibold">
                  行号
                </th>
                <th className="border-b border-slate-200 px-3 py-3 font-semibold">品种</th>
                <th className="border-b border-slate-200 px-3 py-3 font-semibold">合同规格</th>
                <th className="border-b border-slate-200 px-3 py-3 font-semibold">原始采购规格</th>
                <th className="border-b border-slate-200 px-3 py-3 font-semibold">件支信息</th>
                <th className="border-b border-slate-200 px-3 py-3 text-right font-semibold">
                  数量
                </th>
                {editing ? (
                  <th className="border-b border-slate-200 px-3 py-3 text-center font-semibold">
                    操作
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                return (
                  <tr
                    key={row.localId}
                    className="border-b border-slate-100 text-gray-700 hover:bg-slate-50"
                  >
                    <td className="border-b border-slate-100 px-3 py-3 text-center font-semibold text-gray-900">
                      {index + 1}
                    </td>
                    <td className="border-b border-slate-100 px-3 py-3 align-top">
                      {editing ? (
                        <input
                          value={row.productNameSnapshot}
                          onChange={(e) =>
                            updateRow(row.localId, { productNameSnapshot: e.target.value })
                          }
                          className="h-10 w-40 rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                        />
                      ) : (
                        <div className="font-semibold text-gray-900">
                          {row.productNameSnapshot || "—"}
                        </div>
                      )}
                    </td>
                    <td className="border-b border-slate-100 px-3 py-3">
                      {editing ? (
                        <input
                          value={row.specSnapshot}
                          onChange={(e) => updateRow(row.localId, { specSnapshot: e.target.value })}
                          className="h-10 w-32 rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                        />
                      ) : (
                        row.specSnapshot || "—"
                      )}
                    </td>
                    <td className="border-b border-slate-100 px-3 py-3">
                      {editing ? (
                        <input
                          value={row.originalSpecSnapshot}
                          onChange={(e) =>
                            updateRow(row.localId, { originalSpecSnapshot: e.target.value })
                          }
                          className="h-10 w-32 rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                        />
                      ) : (
                        row.originalSpecSnapshot || "—"
                      )}
                    </td>
                    <td className="border-b border-slate-100 px-3 py-3">
                      {editing ? (
                        <input
                          value={row.packCountPerUnit}
                          onChange={(e) =>
                            updateRow(row.localId, { packCountPerUnit: e.target.value })
                          }
                          placeholder="如：100支/件"
                          className="h-10 w-36 rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                        />
                      ) : (
                        row.packCountPerUnit || "—"
                      )}
                    </td>
                    <td className="border-b border-slate-100 px-3 py-3 text-right">
                      {editing ? (
                        <input
                          value={row.quantityTon || row.quantityCase || row.quantityPiece}
                          onChange={(e) => {
                            const nextValue = normalizeNumberText(e.target.value);
                            if (row.quantityTon) {
                              updateRow(row.localId, { quantityTon: nextValue });
                              return;
                            }
                            if (row.quantityCase) {
                              updateRow(row.localId, { quantityCase: nextValue });
                              return;
                            }
                            updateRow(row.localId, { quantityPiece: nextValue });
                          }}
                          className="h-10 w-24 rounded-xl border border-gray-200 px-3 text-right text-sm outline-none focus:border-gray-900"
                        />
                      ) : (
                        formatRowQuantity(row)
                      )}
                    </td>
                    {editing ? (
                      <td className="border-b border-slate-100 px-3 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => removeRow(row.localId)}
                          className="text-xs font-medium text-slate-400 transition hover:text-red-500"
                        >
                          删除
                        </button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-4 rounded-[14px] border border-gray-200 bg-gray-50 px-4 py-4 md:rounded-3xl md:px-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="text-sm text-gray-500">明细将作为后续库存入库来源。</div>
          <div className="grid grid-cols-3 gap-3 text-sm text-gray-600 md:flex md:flex-wrap md:items-center md:gap-5">
            <div className="rounded-xl bg-white px-3 py-3 text-center shadow-sm md:rounded-none md:bg-transparent md:px-0 md:py-0 md:text-left md:shadow-none">
              总吨数：
              <span className="block text-lg font-extrabold text-gray-900 md:ml-2 md:inline">
                {formatSummaryNumber(summary.totalTon)}
              </span>
            </div>
            <div className="rounded-xl bg-white px-3 py-3 text-center shadow-sm md:rounded-none md:bg-transparent md:px-0 md:py-0 md:text-left md:shadow-none">
              总件数：
              <span className="block text-lg font-extrabold text-gray-900 md:ml-2 md:inline">
                {formatSummaryNumber(summary.totalCase)}
              </span>
            </div>
            <div className="rounded-xl bg-white px-3 py-3 text-center shadow-sm md:rounded-none md:bg-transparent md:px-0 md:py-0 md:text-left md:shadow-none">
              总支数：
              <span className="block text-lg font-extrabold text-gray-900 md:ml-2 md:inline">
                {formatSummaryNumber(summary.totalPiece)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-gray-100 pt-5">
        {editing && (
          <Button
            variant="outline"
            onClick={handleCancel}
            className="h-10 rounded-2xl px-4 text-sm font-semibold"
          >
            取消编辑
          </Button>
        )}
        <Button
          onClick={() => void handleSave()}
          disabled={saving || isVoid}
          className="h-10 rounded-2xl px-5 text-sm font-semibold"
        >
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {saving ? "保存中..." : editing ? "保存修改" : "保存留货单"}
        </Button>
      </div>

      <Modal
        isOpen={selectingContractItems}
        onClose={() => setSelectingContractItems(false)}
        className="max-w-3xl p-0 text-left"
      >
        <div className="border-b border-gray-100 px-6 py-5">
          <div className="text-lg font-bold text-gray-900">选择合同明细</div>
          <div className="mt-1 text-sm text-gray-500">
            新增明细按合同项追加，已在本单或已留完的项不可重复选择。
          </div>
        </div>
        <div className="max-h-[60vh] overflow-y-auto px-5 py-4">
          {loadingContractItems ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              正在加载合同明细...
            </div>
          ) : (
            <div className="space-y-3">
              {contractItems.map((item) => (
                <label
                  key={item.key}
                  className={[
                    "flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 transition",
                    item.disabled
                      ? "cursor-not-allowed border-gray-100 bg-gray-50 text-gray-400"
                      : item.selected
                        ? "border-gray-900 bg-gray-50"
                        : "border-gray-200 bg-white hover:border-gray-300",
                  ].join(" ")}
                >
                  <input
                    type="checkbox"
                    checked={item.selected}
                    disabled={item.disabled}
                    onChange={() => toggleContractItem(item.key)}
                    className="mt-1 h-4 w-4 rounded border-gray-300"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="font-semibold text-gray-900">{item.productName}</div>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                        {item.spec || "—"}
                      </span>
                      <span
                        className={[
                          "rounded-full px-2 py-0.5 text-xs font-semibold",
                          item.status === "completed"
                            ? "bg-gray-100 text-gray-400"
                            : item.status === "partial"
                              ? "bg-amber-50 text-amber-700"
                              : item.status === "in_order"
                                ? "bg-slate-100 text-slate-500"
                                : "bg-emerald-50 text-emerald-700",
                        ].join(" ")}
                      >
                        {item.status === "completed"
                          ? "已留完"
                          : item.status === "partial"
                            ? "部分留货"
                            : item.status === "in_order"
                              ? "已在本单"
                              : "未留"}
                      </span>
                    </div>
                    <div className="mt-2 text-xs text-gray-500">
                      原始：
                      {item.quantityTon > 0 ? ` ${formatSummaryNumber(item.quantityTon)} 吨` : ""}
                      {item.quantityCase > 0 ? ` ${formatSummaryNumber(item.quantityCase)} 件` : ""}
                      {item.quantityPiece > 0
                        ? ` ${formatSummaryNumber(item.quantityPiece)} 支`
                        : ""}
                      <span className="mx-2 text-gray-300">|</span>
                      已留：
                      {item.heldQuantityTon > 0
                        ? ` ${formatSummaryNumber(item.heldQuantityTon)} 吨`
                        : " 0 吨"}
                      {item.heldQuantityCase > 0
                        ? ` ${formatSummaryNumber(item.heldQuantityCase)} 件`
                        : ""}
                      {item.heldQuantityPiece > 0
                        ? ` ${formatSummaryNumber(item.heldQuantityPiece)} 支`
                        : ""}
                      <span className="mx-2 text-gray-300">|</span>
                      剩余：
                      {item.remainingQuantityTon > 0
                        ? ` ${formatSummaryNumber(item.remainingQuantityTon)} 吨`
                        : " 0 吨"}
                      {item.remainingQuantityCase > 0
                        ? ` ${formatSummaryNumber(item.remainingQuantityCase)} 件`
                        : ""}
                      {item.remainingQuantityPiece > 0
                        ? ` ${formatSummaryNumber(item.remainingQuantityPiece)} 支`
                        : ""}
                    </div>
                  </div>
                </label>
              ))}
              {!contractItems.length ? (
                <div className="rounded-2xl border border-dashed border-gray-200 px-4 py-10 text-center text-sm text-gray-400">
                  当前合同暂无可追加明细。
                </div>
              ) : null}
            </div>
          )}
        </div>
        <div className="flex items-center justify-end gap-3 border-t border-gray-100 px-6 py-4">
          <Button
            variant="outline"
            onClick={() => setSelectingContractItems(false)}
            className="h-10 rounded-2xl px-4 text-sm font-semibold"
          >
            取消
          </Button>
          <Button
            onClick={handleImportContractItems}
            className="h-10 rounded-2xl px-4 text-sm font-semibold"
          >
            导入所选明细
          </Button>
        </div>
      </Modal>
    </section>
  );
}
