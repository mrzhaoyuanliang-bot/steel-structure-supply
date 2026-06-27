// src/components/favorites/DeliveryOrderEditor.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  formatPackCountPerUnit,
  formatShipmentQuantity,
  parsePackCountPerUnit,
  resolveCaseQuantityUnit,
} from "@/lib/delivery-order-format";
import { isCaseAndWeightMode, isPieceSplitMode, isWeightOnlyMode } from "@/lib/measurement-mode";
import { getDeliveryOrderStatusLabel } from "@/lib/delivery-order-status";
import type {
  DeliveryOrderDetail,
  DeliveryOrderStatus,
  DeliveryTransportProfile,
} from "@/types/delivery-order";

type DeliveryOrderEditorProps = {
  order: DeliveryOrderDetail;
  onSaved: (order: DeliveryOrderDetail) => void;
  defaultEditing?: boolean;
  onClose?: () => void;
};

type RowState = {
  id: number;
  productNameSnapshot: string;
  specSnapshot: string;
  packCountInput: string;
  quantityPiece: string;
  lineWeightTon: string;
  remark: string;
};

function toText(value: number | null) {
  return value == null ? "" : String(value);
}

function toPositiveNumber(value: string) {
  const num = Number(String(value || "").trim());
  return Number.isFinite(num) && num > 0 ? num : null;
}

function toPositiveInt(value: string) {
  const num = Number(String(value || "").trim());
  if (!Number.isFinite(num)) return null;
  const next = Math.round(num);
  return next > 0 ? next : null;
}

function formatWeightTon(value: number | null) {
  if (value == null || value <= 0) return "—";
  return `${value.toLocaleString("zh-CN", { maximumFractionDigits: 3 })}吨`;
}

function normalizeLookupText(value: string | null | undefined) {
  return String(value || "").trim();
}

export default function DeliveryOrderEditor({
  order,
  onSaved,
  defaultEditing = false,
  onClose,
}: DeliveryOrderEditorProps) {
  const [editing, setEditing] = useState(defaultEditing);
  const [saving, setSaving] = useState(false);
  const [customerNameSnapshot, setCustomerNameSnapshot] = useState(
    order.customerNameSnapshot || ""
  );
  const [consigneeName, setConsigneeName] = useState(order.consigneeName || "");
  const [consigneePhone, setConsigneePhone] = useState(order.consigneePhone || "");
  const [consigneeAddress, setConsigneeAddress] = useState(order.consigneeAddress || "");
  const [driverName, setDriverName] = useState(order.driverName || "");
  const [driverPhone, setDriverPhone] = useState(order.driverPhone || "");
  const [truckPlate, setTruckPlate] = useState(order.truckPlate || "");
  const [status, setStatus] = useState<DeliveryOrderStatus>(order.status);
  const [remark, setRemark] = useState(order.remark || "");
  const [transportLookupKey, setTransportLookupKey] = useState("");
  const [rows, setRows] = useState<RowState[]>([]);

  const findItemMeta = (id: number) => order.items.find((item) => item.id === id);

  useEffect(() => {
    setCustomerNameSnapshot(order.customerNameSnapshot || "");
    setConsigneeName(order.consigneeName || "");
    setConsigneePhone(order.consigneePhone || "");
    setConsigneeAddress(order.consigneeAddress || "");
    setDriverName(order.driverName || "");
    setDriverPhone(order.driverPhone || "");
    setTruckPlate(order.truckPlate || "");
    setStatus(order.status);
    setRemark(order.remark || "");
    setTransportLookupKey("");
    setRows(
      order.items.map((item) => ({
        id: item.id,
        productNameSnapshot: item.productNameSnapshot || "",
        specSnapshot: item.specSnapshot || "",
        packCountInput: isCaseAndWeightMode(item)
          ? toText(item.quantityCase)
          : isWeightOnlyMode(item)
            ? ""
            : toText(parsePackCountPerUnit(item.packCountPerUnit)),
        quantityPiece: isPieceSplitMode(item) ? toText(item.quantityPiece) : "",
        lineWeightTon: toText(item.lineWeightTon),
        remark: item.remark || "",
      }))
    );
  }, [order]);

  useEffect(() => {
    if (!editing) return;

    const nextTruckPlate = normalizeLookupText(truckPlate);
    const nextDriverPhone = normalizeLookupText(driverPhone);
    const nextDriverName = normalizeLookupText(driverName);
    const initialTruckPlate = normalizeLookupText(order.truckPlate);
    const initialDriverPhone = normalizeLookupText(order.driverPhone);
    const initialDriverName = normalizeLookupText(order.driverName);

    let source: "truckPlate" | "driverPhone" | "driverName" | null = null;
    let sourceValue = "";
    if (nextTruckPlate && nextTruckPlate !== initialTruckPlate) {
      source = "truckPlate";
      sourceValue = nextTruckPlate;
    } else if (nextDriverPhone && nextDriverPhone !== initialDriverPhone) {
      source = "driverPhone";
      sourceValue = nextDriverPhone;
    } else if (nextDriverName && nextDriverName !== initialDriverName) {
      source = "driverName";
      sourceValue = nextDriverName;
    } else if (nextTruckPlate && (!nextDriverPhone || !nextDriverName)) {
      source = "truckPlate";
      sourceValue = nextTruckPlate;
    } else if (nextDriverPhone && (!nextTruckPlate || !nextDriverName)) {
      source = "driverPhone";
      sourceValue = nextDriverPhone;
    } else if (nextDriverName && (!nextTruckPlate || !nextDriverPhone)) {
      source = "driverName";
      sourceValue = nextDriverName;
    }

    if (!source || !sourceValue) return;

    const nextLookupKey = `${source}:${sourceValue}`;
    if (transportLookupKey === nextLookupKey) return;

    let alive = true;
    const run = async () => {
      try {
        const query = new URLSearchParams({ excludeId: String(order.id) });
        query.set(source, sourceValue);
        const res = await fetch(`/api/delivery-orders/transport-profile?${query.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = await res.json().catch(() => ({}));
        const profile =
          json?.ok && json?.profile ? (json.profile as DeliveryTransportProfile) : null;
        if (!alive) return;
        setTransportLookupKey(nextLookupKey);
        if (!profile) return;

        if (
          source !== "driverPhone" &&
          profile.driverPhone &&
          (!normalizeLookupText(driverPhone) ||
            normalizeLookupText(driverPhone) === initialDriverPhone)
        ) {
          setDriverPhone(profile.driverPhone);
        }
        if (
          source !== "truckPlate" &&
          profile.truckPlate &&
          (!normalizeLookupText(truckPlate) ||
            normalizeLookupText(truckPlate) === initialTruckPlate)
        ) {
          setTruckPlate(profile.truckPlate);
        }
        if (
          source !== "driverName" &&
          profile.driverName &&
          (!normalizeLookupText(driverName) ||
            normalizeLookupText(driverName) === initialDriverName)
        ) {
          setDriverName(profile.driverName);
        }
      } catch {
        if (alive) setTransportLookupKey(nextLookupKey);
      }
    };

    void run();
    return () => {
      alive = false;
    };
  }, [
    driverName,
    driverPhone,
    editing,
    order.driverName,
    order.driverPhone,
    order.id,
    order.truckPlate,
    transportLookupKey,
    truckPlate,
  ]);

  const updateRow = (id: number, patch: Partial<RowState>) => {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const previewTotals = useMemo(() => {
    const totalWeightTon = rows.reduce(
      (sum, row) => sum + (toPositiveNumber(row.lineWeightTon) || 0),
      0
    );
    return {
      totalWeightTon: totalWeightTon > 0 ? Math.round(totalWeightTon * 1000) / 1000 : null,
    };
  }, [rows]);

  const handleSave = async () => {
    if (!editing || saving) return;

    setSaving(true);
    try {
      const res = await fetch(`/api/delivery-orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerNameSnapshot: customerNameSnapshot.trim() || null,
          consigneeName: consigneeName.trim(),
          consigneePhone: consigneePhone.trim(),
          consigneeAddress: consigneeAddress.trim() || null,
          driverName: driverName.trim() || null,
          driverPhone: driverPhone.trim(),
          truckPlate: truckPlate.trim(),
          status,
          remark: remark.trim() || null,
          items: rows.map((row, index) => ({
            productNameSnapshot:
              row.productNameSnapshot.trim() || findItemMeta(row.id)?.productNameSnapshot || "",
            specSnapshot: row.specSnapshot.trim() || null,
            id: row.id,
            packCountPerUnit: isPieceSplitMode(findItemMeta(row.id))
              ? formatPackCountPerUnit(toPositiveInt(row.packCountInput))
              : null,
            quantityTon: null,
            quantityCase: isCaseAndWeightMode(findItemMeta(row.id))
              ? toPositiveInt(row.packCountInput)
              : isPieceSplitMode(findItemMeta(row.id)) &&
                  toPositiveInt(row.quantityPiece) != null &&
                  toPositiveInt(row.packCountInput) != null
                ? Math.floor(Number(row.quantityPiece) / Number(row.packCountInput))
                : null,
            quantityPiece: isPieceSplitMode(findItemMeta(row.id))
              ? toPositiveInt(row.quantityPiece)
              : null,
            lineWeightTon: toPositiveNumber(row.lineWeightTon),
            remark: row.remark.trim() || null,
            sortOrder: index,
          })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "保存失败");
      }

      toast.success("发货单已更新");
      setEditing(false);
      onSaved(json.order as DeliveryOrderDetail);
      onClose?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="text-base font-bold text-gray-900">编辑发货单</div>
        {!editing ? (
          <>
            <Button
              onClick={() => setEditing(true)}
              className="hidden h-9 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black md:inline-flex"
            >
              编辑
            </Button>
            <Button
              onClick={() => setEditing(true)}
              className="h-10 w-full rounded-xl bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black md:hidden"
            >
              编辑
            </Button>
          </>
        ) : (
          <>
            <div className="hidden gap-3 md:flex">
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
            <div className="grid grid-cols-2 gap-2 md:hidden">
              <Button
                variant="outline"
                onClick={() => {
                  setEditing(false);
                  onClose?.();
                }}
                className="h-10 rounded-xl px-4 text-sm font-semibold"
              >
                取消
              </Button>
              <Button
                onClick={handleSave}
                disabled={saving}
                className="h-10 rounded-xl bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black disabled:bg-gray-300"
              >
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {saving ? "保存中..." : "保存"}
              </Button>
            </div>
          </>
        )}
      </div>

      <div className="mt-4 space-y-4">
        <section className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
          <div className="text-sm font-semibold text-gray-900">抬头信息</div>
          <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_1fr_0.9fr]">
            <div className="rounded-2xl border border-gray-200 bg-white/80 p-4">
              <div className="text-xs font-semibold tracking-wide text-gray-500">收货信息</div>
              <div className="mt-3 grid grid-cols-1 gap-3">
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">客户名称</div>
                  <input
                    value={customerNameSnapshot}
                    onChange={(e) => setCustomerNameSnapshot(e.target.value)}
                    disabled={!editing}
                    placeholder="填写客户名称"
                    className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                  />
                </label>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-1">
                  <label className="block">
                    <div className="mb-1 text-xs text-gray-500">收货人</div>
                    <input
                      value={consigneeName}
                      onChange={(e) => setConsigneeName(e.target.value)}
                      disabled={!editing}
                      placeholder="填写收货人"
                      className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                    />
                  </label>
                  <label className="block">
                    <div className="mb-1 text-xs text-gray-500">收货电话</div>
                    <input
                      value={consigneePhone}
                      onChange={(e) => setConsigneePhone(e.target.value)}
                      disabled={!editing}
                      placeholder="填写收货电话"
                      className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                    />
                  </label>
                </div>
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">收货地址</div>
                  <input
                    value={consigneeAddress}
                    onChange={(e) => setConsigneeAddress(e.target.value)}
                    disabled={!editing}
                    placeholder="填写收货地址"
                    className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                  />
                </label>
              </div>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white/80 p-4">
              <div className="text-xs font-semibold tracking-wide text-gray-500">运输信息</div>
              <div className="mt-3 grid grid-cols-1 gap-3">
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">车号</div>
                  <input
                    value={truckPlate}
                    onChange={(e) => setTruckPlate(e.target.value)}
                    disabled={!editing}
                    placeholder="填写车号"
                    className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                  />
                </label>
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">司机电话</div>
                  <input
                    value={driverPhone}
                    onChange={(e) => setDriverPhone(e.target.value)}
                    disabled={!editing}
                    placeholder="必填，用于司机联系"
                    className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                  />
                </label>
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">司机姓名</div>
                  <input
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    disabled={!editing}
                    placeholder="可不填"
                    className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                  />
                </label>
              </div>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white/80 p-4">
              <div className="text-xs font-semibold tracking-wide text-gray-500">单据信息</div>
              <div className="mt-3 grid grid-cols-1 gap-3">
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">状态</div>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as DeliveryOrderStatus)}
                    disabled={!editing}
                    className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                  >
                    <option value="draft">{getDeliveryOrderStatusLabel("draft")}</option>
                    <option value="confirmed">{getDeliveryOrderStatusLabel("confirmed")}</option>
                    <option value="shipped">{getDeliveryOrderStatusLabel("shipped")}</option>
                  </select>
                </label>
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">备注</div>
                  <input
                    value={remark}
                    onChange={(e) => setRemark(e.target.value)}
                    disabled={!editing}
                    placeholder="填写备注"
                    className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                  />
                </label>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="mt-5 space-y-3 md:hidden">
        {order.items.map((item, index) => {
          const value = rows.find((row) => row.id === item.id);
          const isPieceSplit = isPieceSplitMode(item);
          const isCaseAndWeight = isCaseAndWeightMode(item);
          const isWeightOnly = isWeightOnlyMode(item);
          const caseUnit = resolveCaseQuantityUnit(item);
          const perCaseCount = toPositiveInt(value?.packCountInput || "");
          const quantityPreview = formatShipmentQuantity({
            measurementMode: item.measurementMode,
            productType: item.productType,
            productName: item.productNameSnapshot,
            packCountPerUnit: formatPackCountPerUnit(perCaseCount),
            quantityPiece: isPieceSplit ? toPositiveInt(value?.quantityPiece || "") : null,
            quantityCase: isCaseAndWeight ? toPositiveInt(value?.packCountInput || "") : null,
            quantityTon:
              isCaseAndWeight || isWeightOnly ? toPositiveNumber(value?.lineWeightTon || "") : null,
            showTotalPiece: true,
          });

          return (
            <article
              key={item.id}
              className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4 shadow-[0_1px_0_rgba(15,23,42,0.03)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-gray-900">
                    {index + 1}. {value?.productNameSnapshot || ""}
                  </div>
                  <div className="mt-1 text-xs text-gray-500">
                    规格：{value?.specSnapshot || "—"}
                  </div>
                </div>
                <div className="rounded-xl bg-white px-3 py-2 text-right shadow-sm">
                  <div className="text-[11px] text-gray-400">重量</div>
                  <div className="mt-1 text-sm font-semibold text-gray-900">
                    {formatWeightTon(toPositiveNumber(value?.lineWeightTon || "") || null)}
                  </div>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <label className="block">
                  <div className="mb-1 text-[11px] text-gray-500">
                    {isCaseAndWeight ? `${caseUnit}数` : "每件支数"}
                  </div>
                  {!isWeightOnly ? (
                    <div className="relative">
                      <input
                        value={value?.packCountInput || ""}
                        onChange={(e) =>
                          updateRow(item.id, {
                            packCountInput: e.target.value.replace(/[^\d]/g, ""),
                          })
                        }
                        disabled={!editing}
                        placeholder={isCaseAndWeight ? `${caseUnit}数` : "每件多少支"}
                        className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 pr-12 text-right text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                      />
                      <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-gray-500">
                        {isCaseAndWeight ? caseUnit : "支/件"}
                      </div>
                    </div>
                  ) : (
                    <div className="h-10 rounded-xl border border-gray-200 bg-gray-100 px-3 py-2 text-sm text-gray-400">
                      —
                    </div>
                  )}
                </label>
                <label className="block">
                  <div className="mb-1 text-[11px] text-gray-500">总支数</div>
                  {isPieceSplit ? (
                    <div className="relative">
                      <input
                        value={value?.quantityPiece || ""}
                        onChange={(e) =>
                          updateRow(item.id, {
                            quantityPiece: e.target.value.replace(/[^\d]/g, ""),
                          })
                        }
                        disabled={!editing}
                        placeholder="总支数"
                        className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 pr-9 text-right text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                      />
                      <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-gray-500">
                        支
                      </div>
                    </div>
                  ) : (
                    <div className="h-10 rounded-xl border border-gray-200 bg-gray-100 px-3 py-2 text-sm text-gray-400">
                      —
                    </div>
                  )}
                </label>
                <label className="col-span-2 block">
                  <div className="mb-1 text-[11px] text-gray-500">发货重量（吨）</div>
                  <div className="relative">
                    <input
                      value={value?.lineWeightTon || ""}
                      onChange={(e) => updateRow(item.id, { lineWeightTon: e.target.value })}
                      disabled={!editing}
                      placeholder="重量"
                      className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 pr-9 text-right text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                    />
                    <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-gray-500">
                      吨
                    </div>
                  </div>
                </label>
              </div>

              {editing ? (
                <input
                  value={value?.remark || ""}
                  onChange={(e) => updateRow(item.id, { remark: e.target.value })}
                  disabled={!editing}
                  placeholder={
                    quantityPreview === "数量未填写"
                      ? isCaseAndWeight
                        ? "可只填写吨数，也可同时填写件数和吨数"
                        : isWeightOnly
                          ? "只填写吨数即可"
                          : "输入总支数后自动拆分件+支"
                      : quantityPreview
                  }
                  className="mt-3 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                />
              ) : value?.remark ? (
                <div className="mt-3 text-xs text-gray-500">{value.remark}</div>
              ) : null}
            </article>
          );
        })}
      </div>

      <div className="mt-5 hidden overflow-hidden rounded-2xl border border-gray-200 md:block">
        <div className="grid grid-cols-[1.2fr_1fr_150px_120px_140px] bg-gray-100 px-4 py-3 text-sm font-semibold text-gray-700">
          <div>商品</div>
          <div>规格</div>
          <div>数量</div>
          <div className="text-right">支数</div>
          <div className="text-right">重量</div>
        </div>
        {order.items.map((item) => {
          const value = rows.find((row) => row.id === item.id);
          const isPieceSplit = isPieceSplitMode(item);
          const isCaseAndWeight = isCaseAndWeightMode(item);
          const isWeightOnly = isWeightOnlyMode(item);
          const caseUnit = resolveCaseQuantityUnit(item);
          const perCaseCount = toPositiveInt(value?.packCountInput || "");
          const quantityPreview = formatShipmentQuantity({
            measurementMode: item.measurementMode,
            productType: item.productType,
            productName: item.productNameSnapshot,
            packCountPerUnit: formatPackCountPerUnit(perCaseCount),
            quantityPiece: isPieceSplit ? toPositiveInt(value?.quantityPiece || "") : null,
            quantityCase: isCaseAndWeight ? toPositiveInt(value?.packCountInput || "") : null,
            quantityTon:
              isCaseAndWeight || isWeightOnly ? toPositiveNumber(value?.lineWeightTon || "") : null,
            showTotalPiece: true,
          });
          return (
            <div
              key={item.id}
              className="grid grid-cols-[1.2fr_1fr_150px_120px_140px] items-start border-t border-gray-100 px-4 py-4 text-sm transition-colors hover:bg-gray-50/70"
            >
              <div>
                <input
                  value={value?.productNameSnapshot || ""}
                  onChange={(e) => updateRow(item.id, { productNameSnapshot: e.target.value })}
                  disabled={!editing}
                  placeholder="品名"
                  className="h-auto w-full border-0 bg-transparent px-0 py-0 text-sm font-semibold text-gray-900 outline-none focus:ring-0 disabled:text-gray-900"
                />
              </div>
              <div>
                <input
                  value={value?.specSnapshot || ""}
                  onChange={(e) => updateRow(item.id, { specSnapshot: e.target.value })}
                  disabled={!editing}
                  placeholder="规格"
                  className="h-auto w-full border-0 bg-transparent px-0 py-0 text-sm text-gray-700 outline-none focus:ring-0 disabled:text-gray-700"
                />
              </div>
              <div className="px-2">
                {!isWeightOnly ? (
                  <div className="relative">
                    <input
                      value={value?.packCountInput || ""}
                      onChange={(e) =>
                        updateRow(item.id, { packCountInput: e.target.value.replace(/[^\d]/g, "") })
                      }
                      disabled={!editing}
                      placeholder={isCaseAndWeight ? `${caseUnit}数` : "每件多少支"}
                      className="h-10 w-full rounded-xl border border-gray-200 px-3 pr-16 text-right text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                    />
                    <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-gray-500">
                      {isCaseAndWeight ? caseUnit : "支/件"}
                    </div>
                  </div>
                ) : (
                  <div className="text-sm text-gray-400">—</div>
                )}
              </div>
              <div className="px-2">
                {isPieceSplit ? (
                  <div className="relative">
                    <input
                      value={value?.quantityPiece || ""}
                      onChange={(e) =>
                        updateRow(item.id, { quantityPiece: e.target.value.replace(/[^\d]/g, "") })
                      }
                      disabled={!editing}
                      placeholder="总支数"
                      className="h-10 w-full rounded-xl border border-gray-200 px-3 pr-10 text-right text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                    />
                    <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-gray-500">
                      支
                    </div>
                  </div>
                ) : (
                  <div className="text-right text-sm text-gray-400">—</div>
                )}
              </div>
              <div className="px-2">
                <div className="relative">
                  <input
                    value={value?.lineWeightTon || ""}
                    onChange={(e) => updateRow(item.id, { lineWeightTon: e.target.value })}
                    disabled={!editing}
                    placeholder="重量"
                    className="h-10 w-full rounded-xl border border-gray-200 px-3 pr-10 text-right text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                  />
                  <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-gray-500">
                    吨
                  </div>
                </div>
                {editing ? (
                  <input
                    value={value?.remark || ""}
                    onChange={(e) => updateRow(item.id, { remark: e.target.value })}
                    disabled={!editing}
                    placeholder={
                      quantityPreview === "数量未填写"
                        ? isCaseAndWeight
                          ? "可只填写吨数，也可同时填写件数和吨数"
                          : isWeightOnly
                            ? "只填写吨数即可"
                            : "输入总支数后自动拆分件+支"
                        : quantityPreview
                    }
                    className="mt-2 h-10 w-full rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900 disabled:bg-gray-50"
                  />
                ) : value?.remark ? (
                  <div className="mt-2 text-xs text-gray-500">{value.remark}</div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 rounded-2xl border border-gray-200 bg-gray-50/70 px-4 py-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="text-sm text-gray-500">发货重量以当前明细为准</div>
          <div className="rounded-2xl bg-white px-4 py-3 text-right shadow-sm">
            <div className="text-xs font-medium tracking-wide text-gray-400">总重量</div>
            <div className="mt-1 text-lg font-semibold text-gray-900">
              {formatWeightTon(previewTotals.totalWeightTon)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
