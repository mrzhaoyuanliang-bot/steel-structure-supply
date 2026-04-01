// src/components/favorites/HoldOrderEditor.tsx
"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import type { HoldOrderDetail } from "@/types/hold-order";

type HoldOrderEditorProps = {
  order: HoldOrderDetail;
  onSaved: (order: HoldOrderDetail) => void;
};

type QuantityState = {
  key: string;
  specSnapshot: string;
  quantityTon: string;
  quantityCase: string;
  quantityPiece: string;
};

type ContractOption = {
  id: number;
  contractNo: string;
  buyerName: string | null;
};

function toText(value: number | null) {
  return value == null ? "" : String(value);
}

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

export default function HoldOrderEditor({ order, onSaved }: HoldOrderEditorProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingContracts, setLoadingContracts] = useState(false);
  const [contracts, setContracts] = useState<ContractOption[]>([]);
  const [factoryName, setFactoryName] = useState(order.factoryName);
  const [supplierNameSnapshot, setSupplierNameSnapshot] = useState(order.supplierNameSnapshot || "");
  const [contractOrderId, setContractOrderId] = useState(
    order.contractOrderId == null ? "" : String(order.contractOrderId)
  );
  const [remark, setRemark] = useState(order.remark || "");
  const [rows, setRows] = useState<QuantityState[]>([]);

  useEffect(() => {
    setFactoryName(order.factoryName);
    setSupplierNameSnapshot(order.supplierNameSnapshot || "");
    setContractOrderId(order.contractOrderId == null ? "" : String(order.contractOrderId));
    setRemark(order.remark || "");
    setRows(
      order.items.map((item) => ({
        key: item.key,
        specSnapshot: item.specSnapshot || "",
        quantityTon: toText(item.quantityTon),
        quantityCase: toText(item.quantityCase),
        quantityPiece: toText(item.quantityPiece),
      }))
    );
  }, [order]);

  useEffect(() => {
    if (!order.listId) {
      setContracts([]);
      return;
    }

    let alive = true;
    const run = async () => {
      try {
        setLoadingContracts(true);
        const query = new URLSearchParams({
          page: "1",
          pageSize: "100",
          status: "CONFIRMED",
          sourceFavoriteListId: String(order.listId),
        });
        const res = await fetch(`/api/contracts?${query.toString()}`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!alive) return;
        setContracts(
          res.ok && json?.ok && Array.isArray(json?.items) ? (json.items as ContractOption[]) : []
        );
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
  }, [order.listId]);

  const updateRow = (key: string, patch: Partial<QuantityState>) => {
    setRows((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const handleSave = async () => {
    if (!editing || saving) return;
    if (!factoryName.trim()) {
      toast.error("留货地点不能为空");
      return;
    }
    const normalizedContractOrderId = Number(contractOrderId);
    if (!Number.isInteger(normalizedContractOrderId) || normalizedContractOrderId <= 0) {
      toast.error("请选择合同");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/hold-orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contractOrderId: normalizedContractOrderId,
          factoryName: factoryName.trim(),
          supplierNameSnapshot: supplierNameSnapshot.trim() || null,
          remark: remark.trim() || null,
          items: rows.map((item) => ({
            key: item.key,
            specSnapshot: item.specSnapshot.trim() || null,
            quantityTon: item.quantityTon ? Number(item.quantityTon) : null,
            quantityCase: item.quantityCase ? Number(item.quantityCase) : null,
            quantityPiece: item.quantityPiece ? Number(item.quantityPiece) : null,
          })),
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
    <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="text-base font-bold text-gray-900">编辑留货单</div>
        {!editing ? (
          <Button onClick={() => setEditing(true)} className="h-9 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black">
            编辑
          </Button>
        ) : (
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setEditing(false)} className="h-9 rounded-full px-4 text-sm font-semibold">
              取消
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving}
              className="h-9 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black disabled:bg-gray-300"
            >
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {saving ? "保存中..." : "保存"}
            </Button>
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <select
          value={contractOrderId}
          onChange={(e) => setContractOrderId(e.target.value)}
          disabled={!editing}
          className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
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
          disabled={!editing}
          placeholder="留货地点，例如：宝升"
          className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
        />
        <input
          value={supplierNameSnapshot}
          onChange={(e) => setSupplierNameSnapshot(e.target.value)}
          disabled={!editing}
          placeholder="供应商，例如：福旺"
          className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
        />
        <input
          value={remark}
          onChange={(e) => setRemark(e.target.value)}
          disabled={!editing}
          placeholder="备注，可不填"
          className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50 md:col-span-2"
        />
      </div>

      <div className="mt-4 space-y-3">
        {order.items.map((item) => {
          const value = rows.find((row) => row.key === item.key);
          return (
            <div key={item.key} className="rounded-2xl border border-gray-200 p-4">
              <div className="text-sm font-semibold text-gray-900">{item.productNameSnapshot}</div>
              <div className="mt-1 text-xs text-gray-500">合同规格：{item.originalSpecSnapshot || "—"}</div>
              <div className="mt-1 text-xs text-gray-500">
                {[item.packCountPerUnit, item.warehouseSnapshot].filter(Boolean).join("  ") || "—"}
              </div>
              <input
                value={value?.specSnapshot || ""}
                onChange={(e) => updateRow(item.key, { specSnapshot: e.target.value })}
                disabled={!editing}
                placeholder="留货规格，例如：272*1.8"
                className="mt-3 h-10 w-full rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
              />
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  value={value?.quantityTon || ""}
                  onChange={(e) =>
                    updateRow(item.key, buildExclusiveQuantityPatch("quantityTon", e.target.value))
                  }
                  disabled={!editing}
                  placeholder="吨数"
                  className="h-10 rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                />
                <input
                  value={value?.quantityCase || ""}
                  onChange={(e) =>
                    updateRow(item.key, buildExclusiveQuantityPatch("quantityCase", e.target.value))
                  }
                  disabled={!editing}
                  placeholder="件数"
                  className="h-10 rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                />
                <input
                  value={value?.quantityPiece || ""}
                  onChange={(e) =>
                    updateRow(item.key, buildExclusiveQuantityPatch("quantityPiece", e.target.value))
                  }
                  disabled={!editing}
                  placeholder="支数"
                  className="h-10 rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
