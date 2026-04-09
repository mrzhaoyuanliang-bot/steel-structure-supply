// src/components/favorites/LoadingOrderEditor.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { calculateLoadingOrderItemWeight, calculateLoadingOrderTotals } from "@/lib/loading-order-weight";
import {
  NEED_SUPPLEMENT_HOLD_CODE,
  type LoadingOrderDetail,
  type LoadingOrderSupplementHoldData,
} from "@/types/loading-order";

type LoadingOrderEditorProps = {
  order: LoadingOrderDetail;
  onSaved: (order: LoadingOrderDetail) => void;
};

type QuantityState = {
  id: number;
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

function formatDelta(value: number | null, suffix: string) {
  if (value == null || value <= 0) return null;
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
  const router = useRouter();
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
        id: item.id,
        quantityTon: toText(item.quantityTon),
        quantityCase: toText(item.quantityCase),
        quantityPiece: toText(item.quantityPiece),
      }))
    );
  }, [order]);

  const updateRow = (id: number, patch: Partial<QuantityState>) => {
    setRows((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const previewRows = useMemo(() => {
    return order.items.map((item) => {
      const value = rows.find((row) => row.id === item.id);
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
        id: item.id,
        quantityTon,
        quantityCase,
        quantityPiece,
        lineWeightKg: calculated.lineWeightKg,
        lineWeightTon: calculated.lineWeightTon,
      };
    });
  }, [order.items, rows]);

  const previewTotals = useMemo(() => calculateLoadingOrderTotals(previewRows), [previewRows]);

  const openSupplementHoldOrder = (detail: LoadingOrderSupplementHoldData) => {
    if (!detail.contractOrderId) {
      toast.error("当前装车单缺少合同信息，无法新建补差留货单");
      return;
    }

    const query = new URLSearchParams({
      contractId: String(detail.contractOrderId),
      mode: "supplement",
      loadingOrderId: String(detail.loadingOrderId),
      sourceHoldOrderId: detail.holdOrderId ? String(detail.holdOrderId) : "",
      itemKey: detail.itemKey,
      productName: detail.productNameSnapshot,
      spec: detail.specSnapshot || "",
      warehouse: detail.warehouseSnapshot || "",
      quantityTon: detail.diffTon != null ? String(detail.diffTon) : "",
      quantityCase: detail.diffCase != null ? String(detail.diffCase) : "",
      quantityPiece: detail.diffPiece != null ? String(detail.diffPiece) : "",
      factoryName: order.factoryName || "",
      remark: `补齐库存（来自装车单 #${detail.loadingOrderId}）`,
    });

    router.push(`/favorites/hold-orders/create?${query.toString()}`);
  };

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
            id: item.id,
            quantityTon: item.quantityTon ? Number(item.quantityTon) : null,
            quantityCase: item.quantityCase ? Number(item.quantityCase) : null,
            quantityPiece: item.quantityPiece ? Number(item.quantityPiece) : null,
          })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order) {
        if (json?.code === NEED_SUPPLEMENT_HOLD_CODE && json?.data) {
          const shouldOpen = window.confirm(
            `${json?.msg || "当前装车已超出留货范围"}\n\n是否立即新建补差留货单？`
          );
          if (shouldOpen) {
            openSupplementHoldOrder(json.data as LoadingOrderSupplementHoldData);
          }
          return;
        }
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

      <div className="mt-5 overflow-hidden rounded-2xl border border-gray-200">
        <div className="grid grid-cols-[1.3fr_1fr_120px_120px_120px_120px] bg-gray-100 px-4 py-3 text-sm font-semibold text-gray-700">
          <div>商品</div>
          <div>规格 / 件支</div>
          <div className="text-right">吨数</div>
          <div className="text-right">件数</div>
          <div className="text-right">支数</div>
          <div className="text-right">重量</div>
        </div>
        {order.items.map((item) => {
          const value = rows.find((row) => row.id === item.id);
          const preview = previewRows.find((row) => row.id === item.id);
          const reservedTon = item.reservedQuantityTon;
          const reservedCase = item.reservedQuantityCase;
          const reservedPiece = item.reservedQuantityPiece;
          const actualTon = preview?.quantityTon ?? item.quantityTon;
          const actualCase = preview?.quantityCase ?? item.quantityCase;
          const actualPiece = preview?.quantityPiece ?? item.quantityPiece;
          const overTon =
            actualTon != null && reservedTon != null && actualTon - reservedTon > 0.0001
              ? Number((actualTon - reservedTon).toFixed(3))
              : null;
          const overCase =
            actualCase != null && reservedCase != null && actualCase - reservedCase > 0.0001
              ? Number((actualCase - reservedCase).toFixed(3))
              : null;
          const overPiece =
            actualPiece != null && reservedPiece != null && actualPiece > reservedPiece
              ? actualPiece - reservedPiece
              : null;
          const hintParts = [
            reservedTon != null ? `留货计划 ${formatWeight(reservedTon, "吨")}` : null,
            reservedCase != null ? `留货计划 ${formatWeight(reservedCase, "件")}` : null,
            reservedPiece != null ? `留货计划 ${formatWeight(reservedPiece, "支")}` : null,
            actualTon != null ? `当前装车 ${formatWeight(actualTon, "吨")}` : null,
            actualCase != null ? `当前装车 ${formatWeight(actualCase, "件")}` : null,
            actualPiece != null ? `当前装车 ${formatWeight(actualPiece, "支")}` : null,
            overTon != null ? `超留货 ${formatDelta(overTon, "吨")}` : null,
            overCase != null ? `超留货 ${formatDelta(overCase, "件")}` : null,
            overPiece != null ? `超留货 ${formatDelta(overPiece, "支")}` : null,
          ].filter(Boolean);
          const isOverReserved = overTon != null || overCase != null || overPiece != null;

          return (
            <div
              key={item.id}
              className="grid grid-cols-[1.3fr_1fr_120px_120px_120px_120px] items-start border-t border-gray-100 px-4 py-4 text-sm transition-colors hover:bg-gray-50/70"
            >
              <div>
                <div className="font-semibold text-gray-900">{item.productNameSnapshot}</div>
                <div className="mt-1 text-xs text-gray-400">{item.warehouseSnapshot || "—"}</div>
                {hintParts.length ? (
                  <div
                    className={[
                      "mt-2 inline-flex flex-wrap gap-x-3 gap-y-1 rounded-xl px-2.5 py-1 text-[11px]",
                      isOverReserved ? "bg-amber-50 text-amber-700" : "bg-slate-50 text-slate-500",
                    ].join(" ")}
                  >
                    {hintParts.map((part) => (
                      <span key={part}>{part}</span>
                    ))}
                  </div>
                ) : null}
              </div>
              <div>
                <div className="text-gray-700">{item.specSnapshot || "—"}</div>
                <div className="mt-1 text-xs text-gray-500">
                  {[item.packCountPerUnit].filter(Boolean).join("  ") || "—"}
                </div>
              </div>
              <div className="px-2">
                <input
                  value={value?.quantityTon || ""}
                  onChange={(e) =>
                    updateRow(item.id, buildExclusiveQuantityPatch("quantityTon", e.target.value))
                  }
                  disabled={!editing}
                  placeholder="吨数"
                  className="h-10 w-full rounded-xl border border-gray-200 px-3 text-right text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                />
              </div>
              <div className="px-2">
                <input
                  value={value?.quantityCase || ""}
                  onChange={(e) =>
                    updateRow(item.id, buildExclusiveQuantityPatch("quantityCase", e.target.value))
                  }
                  disabled={!editing}
                  placeholder="件数"
                  className="h-10 w-full rounded-xl border border-gray-200 px-3 text-right text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                />
              </div>
              <div className="px-2">
                <input
                  value={value?.quantityPiece || ""}
                  onChange={(e) =>
                    updateRow(item.id, buildExclusiveQuantityPatch("quantityPiece", e.target.value))
                  }
                  disabled={!editing}
                  placeholder="支数"
                  className="h-10 w-full rounded-xl border border-gray-200 px-3 text-right text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                />
              </div>
              <div className="text-right">
                <div className="text-sm font-semibold text-gray-900">
                  {formatWeight(preview?.lineWeightTon ?? item.lineWeightTon, "吨")}
                </div>
                <div className="mt-1 text-xs text-gray-500">
                  单支重 {formatWeight(item.weightPerPieceKg, "kg")}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 rounded-2xl border border-gray-200 bg-gray-50/70 px-4 py-4">
        <div className="flex items-end justify-between">
          <div className="text-sm text-gray-500">编辑区仅调整装车数量，不改变来源与商品结构</div>
          <div className="rounded-2xl bg-white px-4 py-3 text-right shadow-sm">
            <div className="text-xs font-medium tracking-wide text-gray-400">总重量</div>
            <div className="mt-1 text-lg font-semibold text-gray-900">
              {formatWeight(previewTotals.totalWeightTon, "吨")}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
