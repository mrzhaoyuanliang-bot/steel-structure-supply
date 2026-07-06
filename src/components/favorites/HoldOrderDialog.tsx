// src/components/favorites/HoldOrderDialog.tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { resolveProductCode } from "@/lib/productCatalog";
import { isPipeType, isProfileType } from "@/lib/steelWeight";
import type { ContractDetail } from "@/types/contract";

type HoldOrderDraft = {
  tons: string;
  meters: string;
  pieces: string;
};

export type HoldOrderDialogItem = {
  key: string;
  productId: number;
  productName: string;
  spec: string;
  originalSpecSnapshot?: string | null;
  warehouseName?: string | null;
  pack?: string | null;
  taxPrice?: number | null;
  netPrice?: number | null;
  draft: HoldOrderDraft;
};

type HoldOrderDialogProps = {
  open: boolean;
  listId: number;
  listName: string;
  items: HoldOrderDialogItem[];
  initialContractOrderId?: number | null;
  onClose: () => void;
};

type EditableItem = HoldOrderDialogItem & {
  selected: boolean;
  contractSpecSnapshot: string;
  originalSpecSnapshot: string;
  quantityTon: string;
  quantityCase: string;
  quantityPiece: string;
  disabled: boolean;
  originalQuantityTon: number;
  originalQuantityCase: number;
  originalQuantityPiece: number;
  heldQuantityTon: number;
  heldQuantityCase: number;
  heldQuantityPiece: number;
  remainingQuantityTon: number;
  remainingQuantityCase: number;
  remainingQuantityPiece: number;
  holdStatus: "unheld" | "partial" | "completed";
};

type ContractOption = {
  id: number;
  contractNo: string;
  buyerName: string | null;
  status: "DRAFT" | "CONFIRMED";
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

function normalizeNumberText(value: string) {
  const text = String(value || "").trim();
  if (!text) return "";
  const num = Number(text);
  return Number.isFinite(num) && num > 0 ? text : "";
}

function buildExclusiveQuantityPatch(
  field: "quantityTon" | "quantityCase" | "quantityPiece",
  rawValue: string
) {
  const nextValue = rawValue;
  const normalized = normalizeNumberText(rawValue);
  const shouldClearOthers = Boolean(normalized);

  return {
    quantityTon: field === "quantityTon" ? nextValue : shouldClearOthers ? "" : undefined,
    quantityCase: field === "quantityCase" ? nextValue : shouldClearOthers ? "" : undefined,
    quantityPiece: field === "quantityPiece" ? nextValue : shouldClearOthers ? "" : undefined,
  };
}

function resolveHoldQuantityMode(input: { productName?: string | null; key?: string | null }) {
  const productName = String(input.productName || "").trim();
  const keyText = String(input.key || "").trim();
  const keyHead = keyText.split("|")[0] || "";
  const productCode =
    resolveProductCode(productName) || resolveProductCode(keyHead) || resolveProductCode(keyText);

  if (
    productCode === "coil_galvanized" ||
    productCode === "coil_color" ||
    productName.includes("镀锌卷") ||
    productName.includes("彩涂卷") ||
    productName.includes("彩钢卷")
  ) {
    return "CASE" as const;
  }

  if (productCode === "c_steel" || productCode === "z_steel" || productName.includes("带钢")) {
    return "TON" as const;
  }

  if (
    isPipeType(productCode) ||
    (isProfileType(productCode) && productCode !== "c_steel" && productCode !== "z_steel") ||
    productName.includes("管") ||
    productName.includes("角钢") ||
    productName.includes("槽钢") ||
    productName.includes("工字钢") ||
    productName.includes("H型钢") ||
    productName.includes("h型钢")
  ) {
    return "PIECE" as const;
  }

  return "TON" as const;
}

function parseContractItemDraft(input: {
  productName?: string | null;
  key?: string | null;
  quantityText?: string | null;
  quantityPiece?: number | null;
  weight?: number | null;
}) {
  const mode = resolveHoldQuantityMode(input);
  const weightValue = Number(input.weight);
  const text = String(input.quantityText || "").trim();
  const quantityPieceValue = input.quantityPiece;

  if (mode === "CASE") {
    const caseMatch = text.match(/([\d.]+)\s*件(?!\s*\+)/);
    return { tons: "", meters: caseMatch?.[1] || "", pieces: "" };
  }

  if (mode === "PIECE") {
    if (quantityPieceValue != null && quantityPieceValue > 0) {
      return { tons: "", meters: "", pieces: String(quantityPieceValue) };
    }
    const totalPieceMatch = text.match(/共\s*(\d+)\s*支/);
    const pieceMatch = text.match(/([\d.]+)\s*支(?!\s*\/\s*件)/);
    const resolvedPieces = totalPieceMatch?.[1] || pieceMatch?.[1] || "";
    if (resolvedPieces) {
      return { tons: "", meters: "", pieces: resolvedPieces };
    }
    if (Number.isFinite(weightValue) && weightValue > 0) {
      return { tons: String(weightValue), meters: "", pieces: "" };
    }
    return { tons: "", meters: "", pieces: "" };
  }

  if (Number.isFinite(weightValue) && weightValue > 0) {
    return { tons: String(weightValue), meters: "", pieces: "" };
  }

  return { tons: "", meters: "", pieces: "" };
}

function formatNumber(value: number) {
  if (!Number.isFinite(value)) return "0";
  return value.toFixed(3).replace(/\.?0+$/, "");
}

function resolveQuantityFields(item: EditableItem) {
  const fields: Array<{
    key: "quantityTon" | "quantityCase" | "quantityPiece";
    label: string;
    unit: string;
    remaining: number;
  }> = [];

  if (item.originalQuantityTon > 0 || item.remainingQuantityTon > 0) {
    fields.push({
      key: "quantityTon",
      label: "留货吨数",
      unit: "吨",
      remaining: item.remainingQuantityTon,
    });
  }
  if (item.originalQuantityCase > 0 || item.remainingQuantityCase > 0) {
    fields.push({
      key: "quantityCase",
      label: "留货件数",
      unit: "件",
      remaining: item.remainingQuantityCase,
    });
  }
  if (item.originalQuantityPiece > 0 || item.remainingQuantityPiece > 0) {
    fields.push({
      key: "quantityPiece",
      label: "留货支数",
      unit: "支",
      remaining: item.remainingQuantityPiece,
    });
  }

  if (fields.length > 0) return fields;

  return [
    {
      key: "quantityTon" as const,
      label: "留货吨数",
      unit: "吨",
      remaining: item.remainingQuantityTon,
    },
  ];
}

export default function HoldOrderDialog({
  open,
  listId,
  listName,
  initialContractOrderId,
  onClose,
}: HoldOrderDialogProps) {
  const router = useRouter();
  const [factoryName, setFactoryName] = useState("");
  const [supplierNameSnapshot, setSupplierNameSnapshot] = useState("");
  const [remark, setRemark] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingContracts, setLoadingContracts] = useState(false);
  const [loadingContractItems, setLoadingContractItems] = useState(false);
  const [contracts, setContracts] = useState<ContractOption[]>([]);
  const [contractOrderId, setContractOrderId] = useState("");
  const [rows, setRows] = useState<EditableItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setFactoryName("");
    setSupplierNameSnapshot("");
    setRemark("");
    setContractOrderId(initialContractOrderId ? String(initialContractOrderId) : "");
    setRows([]);
  }, [initialContractOrderId, listId, open]);

  useEffect(() => {
    if (!open || !listId) return;

    let alive = true;
    const run = async () => {
      try {
        setLoadingContracts(true);
        const query = new URLSearchParams({
          page: "1",
          pageSize: "100",
          status: "CONFIRMED",
          sourceFavoriteListId: String(listId),
        });
        const res = await fetch(`/api/contracts?${query.toString()}`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!alive) return;
        const nextItems =
          res.ok && json?.ok && Array.isArray(json?.items) ? (json.items as ContractOption[]) : [];
        setContracts(nextItems);
        if (
          initialContractOrderId &&
          nextItems.some((item) => item.id === initialContractOrderId)
        ) {
          setContractOrderId(String(initialContractOrderId));
        } else if (nextItems.length === 1) {
          setContractOrderId(String(nextItems[0].id));
        }
      } catch {
        if (alive) setContracts([]);
      } finally {
        if (alive) setLoadingContracts(false);
      }
    };

    void run();
    return () => {
      alive = false;
    };
  }, [initialContractOrderId, listId, open]);

  const loadContractRows = async (normalizedContractId: number): Promise<EditableItem[]> => {
    const res = await fetch(`/api/contracts/${normalizedContractId}`, { cache: "no-store" });
    const json = (await res.json().catch(() => ({}))) as ContractDetailResponse;
    if (!res.ok || json?.ok === false || !json?.order) {
      throw new Error(json?.msg || "合同明细加载失败");
    }

    return json.order.items.map((item) => {
      const itemKey = String(item.key || "").trim();
      const resolvedItemKey = itemKey || `contract-item-${item.id}`;
      const draft = parseContractItemDraft({
        productName: item.productName,
        key: resolvedItemKey,
        quantityText: item.quantityText,
        quantityPiece: (item as { quantityPiece?: number | null }).quantityPiece ?? null,
        weight: item.weight,
      });
      const heldUsage = Array.isArray(json.heldItemUsages)
        ? json.heldItemUsages.find((usage) => String(usage.key || "").trim() === resolvedItemKey)
        : null;
      const originalQuantityTon = Number(draft.tons || 0);
      const originalQuantityCase = Number(draft.meters || 0);
      const originalQuantityPiece = Number(draft.pieces || 0);
      const heldQuantityTon = Number(heldUsage?.heldQuantityTon || 0);
      const heldQuantityCase = Number(heldUsage?.heldQuantityCase || 0);
      const heldQuantityPiece = Number(heldUsage?.heldQuantityPiece || 0);
      const remainingQuantityTon = Math.max(0, originalQuantityTon - heldQuantityTon);
      const remainingQuantityCase = Math.max(0, originalQuantityCase - heldQuantityCase);
      const remainingQuantityPiece = Math.max(0, originalQuantityPiece - heldQuantityPiece);
      const disabled =
        remainingQuantityTon <= 0 && remainingQuantityCase <= 0 && remainingQuantityPiece <= 0;
      const hasHeld = heldQuantityTon > 0 || heldQuantityCase > 0 || heldQuantityPiece > 0;
      const hasRemaining =
        remainingQuantityTon > 0 || remainingQuantityCase > 0 || remainingQuantityPiece > 0;
      const holdStatus: EditableItem["holdStatus"] = disabled
        ? "completed"
        : hasHeld && hasRemaining
          ? "partial"
          : "unheld";

      return {
        key: resolvedItemKey,
        productId: item.productId || 0,
        productName: item.productName,
        spec: item.specDisplay || item.spec || "",
        contractSpecSnapshot: item.specDisplay || item.spec || "",
        originalSpecSnapshot: item.specDisplay || item.spec || "",
        warehouseName: null,
        pack: null,
        taxPrice: item.contractPrice ?? item.mappedPrice ?? null,
        netPrice: item.contractPrice ?? null,
        draft,
        selected: false,
        quantityTon: normalizeNumberText(
          remainingQuantityTon > 0 ? String(remainingQuantityTon) : ""
        ),
        quantityCase: normalizeNumberText(
          remainingQuantityCase > 0 ? String(remainingQuantityCase) : ""
        ),
        quantityPiece: normalizeNumberText(
          remainingQuantityPiece > 0 ? String(remainingQuantityPiece) : ""
        ),
        disabled,
        originalQuantityTon,
        originalQuantityCase,
        originalQuantityPiece,
        heldQuantityTon,
        heldQuantityCase,
        heldQuantityPiece,
        remainingQuantityTon,
        remainingQuantityCase,
        remainingQuantityPiece,
        holdStatus,
      };
    });
  };

  const refreshContractRows = useCallback(async () => {
    if (!open) return;

    const normalizedContractId = Number(contractOrderId);
    if (!Number.isInteger(normalizedContractId) || normalizedContractId <= 0) {
      setRows([]);
      return;
    }

    try {
      setLoadingContractItems(true);
      const nextRows = await loadContractRows(normalizedContractId);
      setRows(nextRows);
    } catch (error) {
      setRows([]);
      toast.error(error instanceof Error ? error.message : "合同明细加载失败");
    } finally {
      setLoadingContractItems(false);
    }
  }, [contractOrderId, open]);

  useEffect(() => {
    void refreshContractRows();
  }, [refreshContractRows]);

  useEffect(() => {
    if (!open) return;

    const handleWindowFocus = () => {
      void refreshContractRows();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshContractRows();
      }
    };

    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [open, refreshContractRows]);

  const selectedCount = useMemo(
    () => rows.filter((item) => item.selected && !item.disabled).length,
    [rows]
  );

  if (!open) return null;

  const updateRow = (key: string, patch: Partial<EditableItem>) => {
    setRows((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const handleSave = async () => {
    if (saving) return;

    const selectedItems = rows.filter((item) => item.selected && !item.disabled);
    if (!selectedItems.length) {
      toast.error("请先勾选要留货的商品");
      return;
    }

    const normalizedFactoryName = factoryName.trim();
    if (!normalizedFactoryName) {
      toast.error("请填写留货厂家");
      return;
    }

    const normalizedContractOrderId = Number(contractOrderId);
    if (!Number.isInteger(normalizedContractOrderId) || normalizedContractOrderId <= 0) {
      toast.error("请选择合同");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/hold-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listId,
          contractOrderId: normalizedContractOrderId,
          factoryName: normalizedFactoryName,
          supplierNameSnapshot: supplierNameSnapshot.trim() || null,
          remark: remark.trim() || null,
          items: selectedItems.map((item) => ({
            key: item.key,
            productNameSnapshot: item.productName,
            originalSpecSnapshot:
              item.originalSpecSnapshot.trim() || item.contractSpecSnapshot.trim() || null,
            specSnapshot: item.contractSpecSnapshot.trim() || null,
            warehouseSnapshot: item.warehouseName || null,
            packCountPerUnit: item.pack || null,
            quantityTon: item.quantityTon ? Number(item.quantityTon) : null,
            quantityCase: item.quantityCase ? Number(item.quantityCase) : null,
            quantityPiece: item.quantityPiece ? Number(item.quantityPiece) : null,
            unitPriceWithTax: item.taxPrice ?? null,
            unitPriceWithoutTax: item.netPrice ?? null,
          })),
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "保存失败");
      }

      const createdHoldOrderId = Number(json?.order?.id || 0);
      if (!Number.isInteger(createdHoldOrderId) || createdHoldOrderId <= 0) {
        throw new Error("留货单已生成，但未返回有效留货单编号");
      }

      const inventoryRes = await fetch(`/api/hold-orders/${createdHoldOrderId}/create-inventory`, {
        method: "POST",
      });
      const inventoryJson = await inventoryRes.json().catch(() => ({}));
      if (!inventoryRes.ok || inventoryJson?.ok === false) {
        throw new Error(inventoryJson?.msg || "留货单已生成，但自动建库存失败");
      }

      setLoadingContractItems(true);
      const refreshedRows = await loadContractRows(normalizedContractOrderId);
      setRows(refreshedRows);
      const hasRemainingItems = refreshedRows.some((item) => !item.disabled);

      if (hasRemainingItems) {
        toast.success("留货单已生成并自动入库，可继续留货");
        setFactoryName("");
        setSupplierNameSnapshot("");
        setRemark("");
        return;
      }

      toast.success("留货单已生成并自动入库");
      onClose();
      router.push(`/favorites/inventory?contractId=${normalizedContractOrderId}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setLoadingContractItems(false);
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[75] flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div className="w-full max-w-3xl rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-bold text-gray-900">生成留货单</div>
            <div className="mt-1 text-sm text-gray-500">当前清单：{listName}</div>
          </div>
          <Button
            variant="outline"
            onClick={onClose}
            className="h-8 rounded-full px-3 text-xs font-semibold"
          >
            关闭
          </Button>
        </div>

        <div className="mt-4 max-h-[55vh] space-y-3 overflow-y-auto pr-1">
          {loadingContractItems ? (
            <div className="flex items-center justify-center gap-3 rounded-2xl border border-gray-200 bg-gray-50 px-4 py-10 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              正在加载合同明细...
            </div>
          ) : rows.length ? (
            rows.map((item) =>
              (() => {
                const quantityFields = resolveQuantityFields(item);
                return (
                  <div
                    key={item.key}
                    className={`rounded-2xl border p-4 ${
                      item.disabled ? "border-gray-100 bg-gray-50 text-gray-400" : "border-gray-200"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={item.selected}
                        onChange={(e) => updateRow(item.key, { selected: e.target.checked })}
                        disabled={item.disabled}
                        className="mt-1 h-4 w-4 rounded border-gray-300 text-gray-900 focus:ring-gray-900"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <div
                            className={`text-sm font-semibold ${item.disabled ? "text-gray-400" : "text-gray-900"}`}
                          >
                            {item.productName}
                          </div>
                          {item.contractSpecSnapshot ? (
                            <div className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600">
                              合同规格 {item.contractSpecSnapshot}
                            </div>
                          ) : null}
                          {item.holdStatus === "completed" ? (
                            <div className="rounded-full bg-gray-200 px-2.5 py-1 text-xs font-semibold text-gray-500">
                              已留完
                            </div>
                          ) : item.holdStatus === "partial" ? (
                            <div className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                              部分留货
                            </div>
                          ) : (
                            <div className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                              未留
                            </div>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-3 text-xs text-gray-500">
                          {item.pack ? <span>{item.pack}</span> : null}
                          {item.warehouseName ? <span>{item.warehouseName}</span> : null}
                          {item.originalQuantityTon > 0 ? (
                            <span>原始：{formatNumber(item.originalQuantityTon)} 吨</span>
                          ) : null}
                          {item.originalQuantityCase > 0 ? (
                            <span>原始：{formatNumber(item.originalQuantityCase)} 件</span>
                          ) : null}
                          {item.originalQuantityPiece > 0 ? (
                            <span>原始：{formatNumber(item.originalQuantityPiece)} 支</span>
                          ) : null}
                          {item.heldQuantityTon > 0 ? (
                            <span>已留：{formatNumber(item.heldQuantityTon)} 吨</span>
                          ) : null}
                          {item.heldQuantityCase > 0 ? (
                            <span>已留：{formatNumber(item.heldQuantityCase)} 件</span>
                          ) : null}
                          {item.heldQuantityPiece > 0 ? (
                            <span>已留：{formatNumber(item.heldQuantityPiece)} 支</span>
                          ) : null}
                          {item.remainingQuantityTon > 0 ? (
                            <span>剩余：{formatNumber(item.remainingQuantityTon)} 吨</span>
                          ) : null}
                          {item.remainingQuantityCase > 0 ? (
                            <span>剩余：{formatNumber(item.remainingQuantityCase)} 件</span>
                          ) : null}
                          {item.remainingQuantityPiece > 0 ? (
                            <span>剩余：{formatNumber(item.remainingQuantityPiece)} 支</span>
                          ) : null}
                        </div>
                        <div className="mt-2 text-xs font-medium text-gray-500">
                          当前合同项按
                          {quantityFields.map((field) => field.unit).join(" / ")}
                          口径留货
                        </div>
                        <label className="mt-3 block">
                          <div className="mb-1 text-xs font-medium text-gray-500">
                            原始采购规格 / 留货规格
                          </div>
                          <input
                            value={item.originalSpecSnapshot}
                            onChange={(e) =>
                              updateRow(item.key, {
                                originalSpecSnapshot: e.target.value,
                              })
                            }
                            disabled={item.disabled || !item.selected}
                            placeholder="例如：355*1.8"
                            className="h-10 w-full rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50 disabled:text-gray-400"
                          />
                          <div className="mt-1 text-xs text-gray-400">
                            {item.selected
                              ? "合同规格用于后续装车/发货对齐，原始采购规格用于留货/入库。"
                              : "请先勾选该项，再填写原始采购规格。"}
                          </div>
                        </label>
                        <div
                          className={`mt-3 grid grid-cols-1 gap-3 ${
                            quantityFields.length === 1
                              ? ""
                              : quantityFields.length === 2
                                ? "sm:grid-cols-2"
                                : "sm:grid-cols-3"
                          }`}
                        >
                          {quantityFields.map((field) => (
                            <label key={field.key} className="block">
                              <div className="mb-1 text-xs font-medium text-gray-500">
                                {field.label}
                              </div>
                              <input
                                value={item[field.key]}
                                onChange={(e) =>
                                  updateRow(
                                    item.key,
                                    buildExclusiveQuantityPatch(field.key, e.target.value)
                                  )
                                }
                                disabled={item.disabled || !item.selected}
                                placeholder={
                                  field.remaining > 0
                                    ? `最多 ${formatNumber(field.remaining)} ${field.unit}`
                                    : field.label
                                }
                                className="h-10 w-full rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50 disabled:text-gray-400"
                              />
                              <div className="mt-1 text-xs text-gray-400">
                                剩余可留 {formatNumber(field.remaining)} {field.unit}
                              </div>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()
            )
          ) : (
            <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-400">
              {contractOrderId ? "当前合同暂无可留货明细。" : "请先选择合同。"}
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <select
            value={contractOrderId}
            onChange={(e) => setContractOrderId(e.target.value)}
            className="h-11 rounded-2xl border border-gray-200 px-4 text-sm text-gray-900 outline-none focus:border-gray-900"
          >
            <option value="">
              {loadingContracts
                ? "正在加载合同..."
                : contracts.length
                  ? "请选择合同"
                  : "请先签合同"}
            </option>
            {contracts.map((contract) => (
              <option key={contract.id} value={contract.id}>
                {contract.contractNo}
                {contract.buyerName ? ` | ${contract.buyerName}` : ""}
              </option>
            ))}
          </select>
          <input
            value={supplierNameSnapshot}
            onChange={(e) => setSupplierNameSnapshot(e.target.value)}
            placeholder="供应商，例如：福旺"
            className="h-11 rounded-2xl border border-gray-200 px-4 text-sm text-gray-900 outline-none focus:border-gray-900"
          />
          <input
            value={factoryName}
            onChange={(e) => setFactoryName(e.target.value)}
            placeholder="留货厂家 / 留货地点，例如：宝升"
            className="h-11 rounded-2xl border border-gray-200 px-4 text-sm text-gray-900 outline-none focus:border-gray-900"
          />
          <input
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            placeholder="备注，可不填"
            className="h-11 rounded-2xl border border-gray-200 px-4 text-sm text-gray-900 outline-none focus:border-gray-900"
          />
        </div>

        <div className="mt-3 text-xs text-gray-500">
          {contracts.length
            ? "留货按合同明细生成，已留货的合同项会置灰并禁止重复选择。"
            : loadingContracts
              ? "正在加载当前清单下的合同..."
              : "当前清单下暂无已确认合同，请先签合同。"}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-gray-500">已勾选 {selectedCount} 项</div>
          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={() => router.push(`/favorites/hold-orders?listId=${listId}`)}
              className="h-9 rounded-full px-4 text-sm font-semibold"
            >
              查看本清单留货记录
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving}
              className="h-9 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black disabled:bg-gray-300"
            >
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {saving ? "保存中..." : "保存留货单"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
