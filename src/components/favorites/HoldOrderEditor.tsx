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
  quantityTon: string;
  quantityMeter: string;
  quantityPiece: string;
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
  field: "quantityTon" | "quantityMeter" | "quantityPiece",
  rawValue: string
) {
  const nextValue = rawValue;
  const normalized = normalizeNumberText(rawValue);
  const shouldClearOthers = Boolean(normalized);

  return {
    quantityTon: field === "quantityTon" ? nextValue : shouldClearOthers ? "" : undefined,
    quantityMeter: field === "quantityMeter" ? nextValue : shouldClearOthers ? "" : undefined,
    quantityPiece: field === "quantityPiece" ? nextValue : shouldClearOthers ? "" : undefined,
  };
}

export default function HoldOrderEditor({ order, onSaved }: HoldOrderEditorProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [factoryName, setFactoryName] = useState(order.factoryName);
  const [remark, setRemark] = useState(order.remark || "");
  const [rows, setRows] = useState<QuantityState[]>([]);

  useEffect(() => {
    setFactoryName(order.factoryName);
    setRemark(order.remark || "");
    setRows(
      order.items.map((item) => ({
        key: item.key,
        quantityTon: toText(item.quantityTon),
        quantityMeter: toText(item.quantityMeter),
        quantityPiece: toText(item.quantityPiece),
      }))
    );
  }, [order]);

  const updateRow = (key: string, patch: Partial<QuantityState>) => {
    setRows((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const handleSave = async () => {
    if (!editing || saving) return;
    if (!factoryName.trim()) {
      toast.error("留货厂家不能为空");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/hold-orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          factoryName: factoryName.trim(),
          remark: remark.trim() || null,
          items: rows.map((item) => ({
            key: item.key,
            quantityTon: item.quantityTon ? Number(item.quantityTon) : null,
            quantityMeter: item.quantityMeter ? Number(item.quantityMeter) : null,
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
        <input
          value={factoryName}
          onChange={(e) => setFactoryName(e.target.value)}
          disabled={!editing}
          placeholder="留货厂家"
          className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
        />
        <input
          value={remark}
          onChange={(e) => setRemark(e.target.value)}
          disabled={!editing}
          placeholder="备注，可不填"
          className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
        />
      </div>

      <div className="mt-4 space-y-3">
        {order.items.map((item) => {
          const value = rows.find((row) => row.key === item.key);
          return (
            <div key={item.key} className="rounded-2xl border border-gray-200 p-4">
              <div className="text-sm font-semibold text-gray-900">{item.productNameSnapshot}</div>
              <div className="mt-1 text-sm text-gray-600">{item.specSnapshot || "—"}</div>
              <div className="mt-1 text-xs text-gray-500">
                {[item.packCountPerUnit, item.warehouseSnapshot].filter(Boolean).join("  ") || "—"}
              </div>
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
                  value={value?.quantityMeter || ""}
                  onChange={(e) =>
                    updateRow(item.key, buildExclusiveQuantityPatch("quantityMeter", e.target.value))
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
