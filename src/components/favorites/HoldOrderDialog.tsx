// src/components/favorites/HoldOrderDialog.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";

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
  quantityTon: string;
  quantityCase: string;
  quantityPiece: string;
};

type ContractOption = {
  id: number;
  contractNo: string;
  buyerName: string | null;
  status: "DRAFT" | "CONFIRMED";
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

export default function HoldOrderDialog({
  open,
  listId,
  listName,
  items,
  initialContractOrderId,
  onClose,
}: HoldOrderDialogProps) {
  const router = useRouter();
  const [factoryName, setFactoryName] = useState("");
  const [remark, setRemark] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingContracts, setLoadingContracts] = useState(false);
  const [contracts, setContracts] = useState<ContractOption[]>([]);
  const [contractOrderId, setContractOrderId] = useState("");
  const [rows, setRows] = useState<EditableItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setFactoryName("");
    setRemark("");
    setContractOrderId(initialContractOrderId ? String(initialContractOrderId) : "");
    setRows(
      items.map((item) => ({
        ...item,
        selected: false,
        quantityTon: normalizeNumberText(item.draft.tons),
        quantityCase: normalizeNumberText(item.draft.meters),
        quantityPiece: normalizeNumberText(item.draft.pieces),
      }))
    );
  }, [initialContractOrderId, items, open]);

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
        if (initialContractOrderId && nextItems.some((item) => item.id === initialContractOrderId)) {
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

  const selectedCount = useMemo(() => rows.filter((item) => item.selected).length, [rows]);

  if (!open) return null;

  const updateRow = (key: string, patch: Partial<EditableItem>) => {
    setRows((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const handleSave = async () => {
    if (saving) return;

    const selectedItems = rows.filter((item) => item.selected);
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
          remark: remark.trim() || null,
          items: selectedItems.map((item) => ({
            key: item.key,
            productNameSnapshot: item.productName,
            specSnapshot: item.spec,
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

      toast.success("留货单已生成");
      onClose();
      router.push(`/favorites/hold-orders?listId=${listId}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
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
          <Button variant="outline" onClick={onClose} className="h-8 rounded-full px-3 text-xs font-semibold">
            关闭
          </Button>
        </div>

        <div className="mt-4 max-h-[55vh] space-y-3 overflow-y-auto pr-1">
          {rows.length ? (
            rows.map((item) => (
              <div key={item.key} className="rounded-2xl border border-gray-200 p-4">
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={item.selected}
                    onChange={(e) => updateRow(item.key, { selected: e.target.checked })}
                    className="mt-1 h-4 w-4 rounded border-gray-300 text-gray-900 focus:ring-gray-900"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-gray-900">{item.productName}</div>
                    <div className="mt-1 text-sm text-gray-600">{item.spec || "—"}</div>
                    <div className="mt-1 flex flex-wrap gap-3 text-xs text-gray-500">
                      {item.pack ? <span>{item.pack}</span> : null}
                      {item.warehouseName ? <span>{item.warehouseName}</span> : null}
                      {item.draft.tons ? <span>默认吨数：{item.draft.tons}</span> : null}
                      {item.draft.meters ? <span>默认件数：{item.draft.meters}</span> : null}
                      {item.draft.pieces ? <span>默认支数：{item.draft.pieces}</span> : null}
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        value={item.quantityTon}
                        onChange={(e) =>
                          updateRow(item.key, buildExclusiveQuantityPatch("quantityTon", e.target.value))
                        }
                        placeholder="留货吨数"
                        className="h-10 rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                      />
                      <input
                        value={item.quantityCase}
                        onChange={(e) =>
                          updateRow(item.key, buildExclusiveQuantityPatch("quantityCase", e.target.value))
                        }
                        placeholder="留货件数"
                        className="h-10 rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                      />
                      <input
                        value={item.quantityPiece}
                        onChange={(e) =>
                          updateRow(item.key, buildExclusiveQuantityPatch("quantityPiece", e.target.value))
                        }
                        placeholder="留货支数"
                        className="h-10 rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-400">
              当前清单暂无商品。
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
              {loadingContracts ? "正在加载合同..." : contracts.length ? "请选择合同" : "请先签合同"}
            </option>
            {contracts.map((contract) => (
              <option key={contract.id} value={contract.id}>
                {contract.contractNo}
                {contract.buyerName ? ` | ${contract.buyerName}` : ""}
              </option>
            ))}
          </select>
          <input
            value={factoryName}
            onChange={(e) => setFactoryName(e.target.value)}
            placeholder="留货厂家，例如：宝升"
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
            ? "留货单会使用所选合同号贯穿到装车单。"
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
