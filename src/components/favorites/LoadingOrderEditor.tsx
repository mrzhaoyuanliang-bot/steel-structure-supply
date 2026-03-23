// src/components/favorites/LoadingOrderEditor.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { calculateLoadingOrderItemWeight, calculateLoadingOrderTotals } from "@/lib/loading-order-weight";
import type { LoadingOrderDetail } from "@/types/loading-order";

type LoadingOrderEditorProps = {
  order: LoadingOrderDetail;
  onSaved: (order: LoadingOrderDetail) => void;
};

type QuantityState = {
  key: string;
  quantityTon: string;
  quantityCase: string;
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

function formatWeight(value: number | null, suffix: string) {
  if (value == null || value <= 0) return "—";
  return `${value.toLocaleString("zh-CN", { maximumFractionDigits: 3 })}${suffix}`;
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

export default function LoadingOrderEditor({ order, onSaved }: LoadingOrderEditorProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [companyName, setCompanyName] = useState(order.companyName || "");
  const [pickupPerson, setPickupPerson] = useState(order.pickupPerson || "");
  const [truckPlate, setTruckPlate] = useState(order.truckPlate || "");
  const [remark, setRemark] = useState(order.remark || "");
  const [rows, setRows] = useState<QuantityState[]>([]);

  useEffect(() => {
    setCompanyName(order.companyName || "");
    setPickupPerson(order.pickupPerson || "");
    setTruckPlate(order.truckPlate || "");
    setRemark(order.remark || "");
    setRows(
      order.items.map((item) => ({
        key: item.key,
        quantityTon: toText(item.quantityTon),
        quantityCase: toText(item.quantityCase),
        quantityPiece: toText(item.quantityPiece),
      }))
    );
  }, [order]);

  const updateRow = (key: string, patch: Partial<QuantityState>) => {
    setRows((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const previewRows = useMemo(() => {
    return order.items.map((item) => {
      const value = rows.find((row) => row.key === item.key);
      const quantityTon = value?.quantityTon ? Number(value.quantityTon) : null;
      const quantityCase = value?.quantityCase ? Number(value.quantityCase) : null;
      const quantityPiece = value?.quantityPiece ? Number(value.quantityPiece) : null;
      const calculated = calculateLoadingOrderItemWeight({
        quantityTon,
        quantityCase,
        quantityPiece,
        packCountPerUnit: item.packCountPerUnit,
        weightPerPieceKg: item.weightPerPieceKg,
      });

      return {
        key: item.key,
        lineWeightKg: calculated.lineWeightKg,
        lineWeightTon: calculated.lineWeightTon,
      };
    });
  }, [order.items, rows]);

  const previewTotals = useMemo(() => calculateLoadingOrderTotals(previewRows), [previewRows]);

  const handleSave = async () => {
    if (!editing || saving) return;

    setSaving(true);
    try {
      const res = await fetch(`/api/loading-orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: companyName.trim() || null,
          pickupPerson: pickupPerson.trim() || null,
          truckPlate: truckPlate.trim() || null,
          remark: remark.trim() || null,
          items: rows.map((item) => ({
            key: item.key,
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

      toast.success("装车单已更新");
      setEditing(false);
      onSaved(json.order as LoadingOrderDetail);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="text-base font-bold text-gray-900">编辑装车单</div>
        {!editing ? (
          <Button
            onClick={() => setEditing(true)}
            className="h-9 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black"
          >
            编辑
          </Button>
        ) : (
          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={() => setEditing(false)}
              className="h-9 rounded-full px-4 text-sm font-semibold"
            >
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
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
          disabled={!editing}
          placeholder="公司名称，例如：福王"
          className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
        />
        <input
          value={pickupPerson}
          onChange={(e) => setPickupPerson(e.target.value)}
          disabled={!editing}
          placeholder="提货人，例如：王娜"
          className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
        />
        <input
          value={truckPlate}
          onChange={(e) => setTruckPlate(e.target.value)}
          disabled={!editing}
          placeholder="车号，可不填"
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
          const preview = previewRows.find((row) => row.key === item.key);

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
              <div className="mt-3 flex flex-wrap gap-3 text-xs text-gray-500">
                <span>单支重量：{formatWeight(item.weightPerPieceKg, "kg")}</span>
                <span>本条重量：{formatWeight(preview?.lineWeightTon ?? item.lineWeightTon, "吨")}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 rounded-2xl bg-gray-50 px-4 py-3 text-sm text-gray-700">
        总重量：{formatWeight(previewTotals.totalWeightTon, "吨")}
      </div>
    </div>
  );
}
