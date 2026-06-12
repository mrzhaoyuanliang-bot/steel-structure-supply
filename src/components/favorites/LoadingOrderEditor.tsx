// src/components/favorites/LoadingOrderEditor.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  resolveEffectivePackCountPerUnitText,
  resolveCaseQuantityUnit,
} from "@/lib/delivery-order-format";
import { resolveLoadingOrderPackCountText } from "@/lib/loading-order-format";
import {
  calculateLoadingOrderItemWeight,
  calculateLoadingOrderTotals,
} from "@/lib/loading-order-weight";
import {
  NEED_SUPPLEMENT_HOLD_CODE,
  type LoadingOrderDetail,
  type LoadingOrderSupplementHoldData,
} from "@/types/loading-order";

type LoadingOrderEditorProps = {
  order: LoadingOrderDetail;
  onSaved: (order: LoadingOrderDetail) => void;
  defaultEditing?: boolean;
  onClose?: () => void;
};

type QuantityState = {
  id: number;
  quantityTon: string;
  quantityCase: string;
  quantityPiece: string;
  packCountPerUnit: string;
  lineWeightTon: string;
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

function formatLoadingQuantity(item: LoadingOrderDetail["items"][number], caseUnit: string) {
  if (item.quantityPiece != null && item.quantityPiece > 0) {
    return `${item.quantityPiece.toLocaleString("zh-CN", {
      maximumFractionDigits: 0,
    })}支`;
  }
  if (item.quantityTon != null && item.quantityTon > 0) {
    return `${item.quantityTon.toLocaleString("zh-CN", {
      maximumFractionDigits: 3,
    })}吨`;
  }
  if (item.quantityCase != null && item.quantityCase > 0) {
    return `${item.quantityCase.toLocaleString("zh-CN", {
      maximumFractionDigits: 3,
    })}${caseUnit}`;
  }
  return "—";
}

function resolveQuantityFieldMeta(item: LoadingOrderDetail["items"][number], caseUnit: string) {
  if (item.quantityTon != null) {
    return {
      field: "quantityTon" as const,
      label: "数量",
      unit: "吨",
      placeholder: "吨数",
    };
  }
  if (item.quantityPiece != null) {
    return {
      field: "quantityPiece" as const,
      label: "数量",
      unit: "支",
      placeholder: "支数",
    };
  }
  return {
    field: "quantityCase" as const,
    label: "数量",
    unit: caseUnit,
    placeholder: `${caseUnit}数`,
  };
}

function resolveEditableActualWeightText(item: LoadingOrderDetail["items"][number]) {
  const lineWeightTon = item.lineWeightTon;
  if (lineWeightTon == null) return "";

  const plannedWeightTon = calculateLoadingOrderItemWeight({
    quantityTon: item.quantityTon,
    quantityCase: item.quantityCase,
    quantityPiece: item.quantityPiece,
    packCountPerUnit: item.packCountPerUnit,
    weightPerPieceKg: item.weightPerPieceKg,
  }).lineWeightTon;

  const hasManualSavedWeight =
    item.updatedAt !== item.createdAt ||
    plannedWeightTon == null ||
    Math.abs(lineWeightTon - plannedWeightTon) > 0.0001;

  return hasManualSavedWeight ? toText(lineWeightTon) : "";
}

function buildExclusiveQuantityPatch(field: "quantityCase" | "quantityPiece", rawValue: string) {
  const nextValue = rawValue;
  const normalized = normalizeNumberText(rawValue);
  const shouldClearOthers = Boolean(normalized);

  return {
    quantityCase: field === "quantityCase" ? nextValue : shouldClearOthers ? "" : undefined,
    quantityPiece: field === "quantityPiece" ? nextValue : shouldClearOthers ? "" : undefined,
  };
}

function buildQuantityPatch(
  field: "quantityTon" | "quantityCase" | "quantityPiece",
  rawValue: string
): Partial<QuantityState> {
  if (field === "quantityTon") {
    return { quantityTon: rawValue };
  }
  return buildExclusiveQuantityPatch(field, rawValue);
}

export default function LoadingOrderEditor({
  order,
  onSaved,
  defaultEditing = false,
  onClose,
}: LoadingOrderEditorProps) {
  const router = useRouter();
  const [editing, setEditing] = useState(defaultEditing);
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
        packCountPerUnit: resolveEffectivePackCountPerUnitText(item.packCountPerUnit, item),
        lineWeightTon: resolveEditableActualWeightText(item),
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
      const manualLineWeightTon = value?.lineWeightTon ? Number(value.lineWeightTon) : null;
      const lineWeightTon = manualLineWeightTon ?? null;
      const lineWeightKg =
        lineWeightTon != null ? Math.round(lineWeightTon * 1000 * 1000) / 1000 : null;

      return {
        id: item.id,
        quantityTon,
        quantityCase,
        quantityPiece,
        lineWeightKg,
        lineWeightTon,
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
            packCountPerUnit: item.packCountPerUnit.trim() || null,
            lineWeightTon: item.lineWeightTon ? Number(item.lineWeightTon) : null,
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
      onClose?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-[16px] border border-gray-200 bg-white p-4 md:rounded-3xl md:p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="text-base font-bold text-gray-950 md:text-gray-900">编辑装车单</div>
          <div className="mt-1 text-sm text-gray-500">
            这里只调整装车信息与装车数量，不影响 PDF 样式和来源结构。
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-gray-100 px-3 py-1 font-medium text-gray-600">
              明细 {rows.length} 行
            </span>
            <span className="rounded-full bg-gray-100 px-3 py-1 font-medium text-gray-600">
              总重 {formatWeight(previewTotals.totalWeightTon, "吨")}
            </span>
            <span className="rounded-full bg-gray-100 px-3 py-1 font-medium text-gray-600">
              补差留货校验保持开启
            </span>
          </div>
        </div>
        {!editing ? (
          <Button
            onClick={() => setEditing(true)}
            className="h-9 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black md:w-auto"
          >
            编辑
          </Button>
        ) : (
          <div className="flex flex-wrap gap-3">
            <Button
              variant="outline"
              onClick={() => {
                setEditing(false);
                onClose?.();
              }}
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

      <div className="mt-4 rounded-[14px] border border-gray-200 bg-gray-50/70 p-4 md:rounded-2xl">
        <div className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
          <div className="text-sm font-semibold text-gray-900">基础信息</div>
          <div className="text-xs text-gray-500">保存后会同步更新当前装车单详情展示。</div>
        </div>
        <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]">
          <div className="rounded-[14px] border border-gray-200 bg-white/80 p-4 md:rounded-2xl">
            <div className="text-xs font-semibold tracking-wide text-gray-500">提货信息</div>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-2">
              <label className="block rounded-xl bg-gray-50 px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0">
                <div className="mb-1 text-xs text-gray-500">公司名称</div>
                <input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  disabled={!editing}
                  placeholder="例如：福王"
                  className="h-10 w-full rounded-2xl border border-gray-200 px-3 text-sm font-semibold outline-none focus:border-gray-900 disabled:border-transparent disabled:bg-transparent disabled:px-0 disabled:text-gray-950 md:h-11 md:px-4 md:font-normal md:disabled:border-gray-200 md:disabled:bg-gray-50 md:disabled:px-4"
                />
              </label>
              <label className="block rounded-xl bg-gray-50 px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0">
                <div className="mb-1 text-xs text-gray-500">提货人</div>
                <input
                  value={pickupPerson}
                  onChange={(e) => setPickupPerson(e.target.value)}
                  disabled={!editing}
                  placeholder="例如：王娜"
                  className="h-10 w-full rounded-2xl border border-gray-200 px-3 text-sm font-semibold outline-none focus:border-gray-900 disabled:border-transparent disabled:bg-transparent disabled:px-0 disabled:text-gray-950 md:h-11 md:px-4 md:font-normal md:disabled:border-gray-200 md:disabled:bg-gray-50 md:disabled:px-4"
                />
              </label>
              <label className="col-span-2 block rounded-xl bg-gray-50 px-3 py-3 md:rounded-none md:bg-transparent md:px-0 md:py-0">
                <div className="mb-1 text-xs text-gray-500">车号</div>
                <input
                  value={truckPlate}
                  onChange={(e) => setTruckPlate(e.target.value)}
                  disabled={!editing}
                  placeholder="可不填"
                  className="h-10 w-full rounded-2xl border border-gray-200 px-3 text-sm font-semibold outline-none focus:border-gray-900 disabled:border-transparent disabled:bg-transparent disabled:px-0 disabled:text-gray-950 md:h-11 md:px-4 md:font-normal md:disabled:border-gray-200 md:disabled:bg-gray-50 md:disabled:px-4"
                />
              </label>
            </div>
          </div>

          <div className="rounded-[14px] border border-gray-200 bg-white/80 p-4 md:rounded-2xl">
            <div className="text-xs font-semibold tracking-wide text-gray-500">备注与说明</div>
            <div className="mt-3 space-y-3">
              <label className="block">
                <div className="mb-1 text-xs text-gray-500">备注</div>
                <input
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  disabled={!editing}
                  placeholder="备注，可不填"
                  className="h-10 w-full rounded-2xl border border-gray-200 px-3 text-sm font-semibold outline-none focus:border-gray-900 disabled:border-transparent disabled:bg-gray-50 disabled:text-gray-950 md:h-11 md:px-4 md:font-normal"
                />
              </label>
              <div className="rounded-2xl bg-gray-50 px-4 py-3 text-xs leading-6 text-gray-500">
                编辑区仅调整装车数量与实际重量。
                <br />
                不改变来源留货、商品结构和 PDF 输出样式。
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 overflow-hidden rounded-[14px] border border-gray-200 md:rounded-2xl">
        <div className="flex items-center justify-between border-b border-gray-200 bg-gray-50 px-4 py-3">
          <div className="text-sm font-semibold text-gray-900">装车明细</div>
          <div className="rounded-full bg-white px-3 py-1 text-xs font-medium text-gray-600">
            {rows.length} 行
          </div>
        </div>
        <div className="hidden grid-cols-[56px_1.4fr_1fr_1fr_140px_130px] bg-gray-100 px-4 py-3 text-sm font-semibold text-gray-700 lg:grid">
          <div className="text-center">No.</div>
          <div>商品</div>
          <div>规格</div>
          <div>件支信息</div>
          <div>留货数量</div>
          <div>装车重量</div>
        </div>
        {order.items.map((item, index) => {
          const value = rows.find((row) => row.id === item.id);
          const preview = previewRows.find((row) => row.id === item.id);
          const caseUnit = resolveCaseQuantityUnit(item);
          const quantityMeta = resolveQuantityFieldMeta(item, caseUnit);
          const packCountText = resolveLoadingOrderPackCountText({
            ...item,
            packCountPerUnit: value?.packCountPerUnit || item.packCountPerUnit,
          });

          return (
            <div
              key={item.id}
              className="border-t border-gray-100 px-4 py-4 text-sm transition-colors hover:bg-gray-50/70"
            >
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-[56px_1.4fr_1fr_1fr_140px_130px] lg:items-start">
                <div className="hidden text-center text-sm font-medium text-gray-500 lg:block">
                  {index + 1}
                </div>
                <div className="col-span-2 lg:col-span-1">
                  <div className="text-base font-bold text-gray-950 lg:text-sm lg:font-semibold lg:text-gray-900">
                    {item.productNameSnapshot}
                  </div>
                  <div className="mt-1 text-xs text-gray-400 lg:hidden">No. {index + 1}</div>
                  {item.warehouseSnapshot ? (
                    <div className="mt-1 text-xs text-gray-400">{item.warehouseSnapshot}</div>
                  ) : null}
                </div>
                <div className="rounded-xl bg-gray-50 px-3 py-3 lg:bg-transparent lg:px-0 lg:py-0">
                  <div className="text-[11px] font-medium tracking-wide text-gray-500 lg:hidden">
                    规格
                  </div>
                  <div className="mt-1 font-semibold text-gray-950 lg:mt-0 lg:font-normal lg:text-gray-700">
                    {item.specSnapshot || "—"}
                  </div>
                </div>
                <div className="px-0 lg:px-2">
                  <div className="rounded-xl bg-gray-50 px-3 py-3 lg:bg-transparent lg:px-0 lg:py-0">
                    <div className="text-[11px] font-medium tracking-wide text-gray-500 lg:hidden">
                      件支信息
                    </div>
                    <div className="font-semibold text-gray-950 lg:font-normal lg:text-gray-700">
                      {packCountText || "—"}
                    </div>
                  </div>
                </div>
                <div className="px-0 lg:px-2">
                  <div className="rounded-xl bg-gray-50 px-3 py-3 lg:bg-transparent lg:px-0 lg:py-0">
                    <div className="text-[11px] font-medium tracking-wide text-gray-500 lg:hidden">
                      留货数量
                    </div>
                    {!editing ? (
                      <div className="mt-1 font-semibold text-gray-950 lg:mt-0 lg:font-medium lg:text-gray-700">
                        {formatLoadingQuantity(item, caseUnit)}
                      </div>
                    ) : (
                      <div className="relative">
                        <input
                          value={value?.[quantityMeta.field] || ""}
                          onChange={(e) =>
                            updateRow(
                              item.id,
                              buildQuantityPatch(quantityMeta.field, e.target.value)
                            )
                          }
                          disabled={!editing}
                          placeholder={quantityMeta.placeholder}
                          className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 pr-8 text-right text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">
                          {quantityMeta.unit}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="px-0 lg:px-2">
                  <label className="block">
                    <div className="mb-1 text-[11px] font-medium tracking-wide text-gray-500 lg:hidden">
                      装车重量
                    </div>
                    <div className="relative">
                      <input
                        value={value?.lineWeightTon || ""}
                        onChange={(e) => updateRow(item.id, { lineWeightTon: e.target.value })}
                        disabled={!editing}
                        placeholder={
                          preview?.lineWeightTon ? String(preview.lineWeightTon) : "实际重量"
                        }
                        className="h-10 w-full rounded-xl border border-gray-200 px-3 pr-8 text-right text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">
                        吨
                      </span>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 rounded-[14px] border border-gray-200 bg-gray-50/70 px-4 py-4 md:rounded-2xl">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="text-sm leading-6 text-gray-500">
            编辑区仅调整装车数量，不改变来源与商品结构
          </div>
          <div className="rounded-[14px] bg-white px-4 py-3 text-right md:min-w-32 md:rounded-2xl">
            <div className="text-xs font-medium tracking-wide text-gray-400">总重量</div>
            <div className="mt-1 text-2xl font-bold text-gray-950 md:text-lg md:font-semibold md:text-gray-900">
              {formatWeight(previewTotals.totalWeightTon, "吨")}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
