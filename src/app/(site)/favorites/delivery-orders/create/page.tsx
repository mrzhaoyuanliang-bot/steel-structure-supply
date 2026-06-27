// src/app/(site)/favorites/delivery-orders/create/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Loader2, Plus, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-hot-toast";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import {
  formatPackCountPerUnit,
  formatShipmentQuantity,
  parsePackCountPerUnit,
} from "@/lib/delivery-order-format";
import {
  isCaseAndWeightMode,
  isPieceSplitMode,
  isWeightOnlyMode,
  type MeasurementMode,
} from "@/lib/measurement-mode";
import type { ContractDetail } from "@/types/contract";
import type { DeliveryTransportProfile } from "@/types/delivery-order";
import type { LoadingOrderDetail } from "@/types/loading-order";

const DEFAULT_SHIPPER_NAME = "天津市钢信通";

type DraftItem = {
  id: string;
  sourceLoadingOrderItemId: number | null;
  productId: number | null;
  sourceContractId: number | null;
  sourceContractNoSnapshot: string | null;
  sourceBuyerNameSnapshot: string | null;
  sourceSupplierNameSnapshot: string | null;
  key: string;
  productNameSnapshot: string;
  productType: string | null;
  measurementMode: MeasurementMode | null;
  specSnapshot: string | null;
  warehouseSnapshot: string | null;
  packCountPerUnit: string | null;
  packCountInput: string;
  quantityPiece: string;
  weightPerPieceKg: number | null;
  lineWeightTon: string;
  remark: string;
  isManual: boolean;
};

function toPositiveNumber(value: unknown) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 1000) / 1000 : null;
}

function toPositiveInt(value: unknown) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const next = Math.round(num);
  return next > 0 ? next : null;
}

function mergeLoadingOrders(orders: LoadingOrderDetail[]): DraftItem[] {
  const merged = new Map<string, DraftItem>();

  orders.forEach((order) => {
    order.items.forEach((item) => {
      const key = String(item.key || "").trim();
      if (!key) return;
      const mergeKey = `${item.sourceContractId || 0}::${item.sourceSupplierNameSnapshot || ""}::${key}`;
      const existing = merged.get(mergeKey);
      const quantityPiece =
        (existing ? Number(existing.quantityPiece || 0) : 0) + (item.quantityPiece || 0);
      const lineWeightTon =
        (existing ? Number(existing.lineWeightTon || 0) : 0) + (item.lineWeightKg || 0) / 1000;

      merged.set(mergeKey, {
        id: existing?.id || `loading-${key}`,
        sourceLoadingOrderItemId: existing?.sourceLoadingOrderItemId || item.id,
        productId: existing?.productId ?? item.productId,
        sourceContractId: existing?.sourceContractId ?? item.sourceContractId,
        sourceContractNoSnapshot:
          existing?.sourceContractNoSnapshot || item.sourceContractNoSnapshot,
        sourceBuyerNameSnapshot: existing?.sourceBuyerNameSnapshot || item.sourceBuyerNameSnapshot,
        sourceSupplierNameSnapshot:
          existing?.sourceSupplierNameSnapshot || item.sourceSupplierNameSnapshot,
        key,
        productNameSnapshot: existing?.productNameSnapshot || item.productNameSnapshot,
        productType: existing?.productType || item.productType,
        measurementMode: existing?.measurementMode || item.measurementMode,
        specSnapshot: existing?.specSnapshot || item.specSnapshot,
        warehouseSnapshot: existing?.warehouseSnapshot || item.warehouseSnapshot,
        packCountPerUnit: existing?.packCountPerUnit || item.packCountPerUnit,
        packCountInput:
          existing?.packCountInput ||
          (isCaseAndWeightMode(item)
            ? String(Math.round(item.quantityCase || 0))
            : isWeightOnlyMode(item)
              ? ""
              : String(
                  parsePackCountPerUnit(existing?.packCountPerUnit || item.packCountPerUnit) || ""
                )),
        quantityPiece:
          isPieceSplitMode(item) && quantityPiece > 0 ? String(Math.round(quantityPiece)) : "",
        weightPerPieceKg: existing?.weightPerPieceKg ?? item.weightPerPieceKg,
        lineWeightTon: lineWeightTon > 0 ? String(Math.round(lineWeightTon * 1000) / 1000) : "",
        remark: existing?.remark || "",
        isManual: false,
      });
    });
  });

  return Array.from(merged.values());
}

function createManualItem(index: number): DraftItem {
  return {
    id: `manual-${Date.now()}-${index}`,
    sourceLoadingOrderItemId: null,
    productId: null,
    sourceContractId: null,
    sourceContractNoSnapshot: null,
    sourceBuyerNameSnapshot: null,
    sourceSupplierNameSnapshot: null,
    key: `manual-${Date.now()}-${index}`,
    productNameSnapshot: "",
    productType: null,
    measurementMode: null,
    specSnapshot: "",
    warehouseSnapshot: "",
    packCountPerUnit: null,
    packCountInput: "",
    quantityPiece: "",
    weightPerPieceKg: null,
    lineWeightTon: "",
    remark: "",
    isManual: true,
  };
}

function inferMeasurementModeFromContractQuantity(quantityText?: string | null): MeasurementMode {
  const text = String(quantityText || "").trim();
  if (!text) return "WEIGHT_ONLY";
  if (text.includes("支/件") || text.includes("支")) return "PIECE_SPLIT";
  if (text.includes("件")) return "CASE_AND_WEIGHT";
  return "WEIGHT_ONLY";
}

function buildDraftItemsFromContract(contract: ContractDetail): DraftItem[] {
  return contract.items.map((item, index) => {
    const quantityText = String(item.quantityText || "").trim();
    const measurementMode = inferMeasurementModeFromContractQuantity(quantityText);
    const pieceMatch = quantityText.match(/共\s*(\d+)\s*支/);
    const caseMatch = quantityText.match(/(\d+)\s*件(?!\s*\+)/);

    return {
      id: `contract-${item.id || index + 1}`,
      sourceLoadingOrderItemId: null,
      productId: item.productId,
      sourceContractId: contract.id,
      sourceContractNoSnapshot: contract.contractNo,
      sourceBuyerNameSnapshot: contract.buyerName || contract.customerName || null,
      sourceSupplierNameSnapshot: null,
      key: String(
        item.key || (item.id ? `contract-item-${item.id}` : `contract-${contract.id}-${index + 1}`)
      ),
      productNameSnapshot: item.productName,
      productType: null,
      measurementMode,
      specSnapshot: item.specDisplay || item.spec || "",
      warehouseSnapshot: "",
      packCountPerUnit:
        measurementMode === "PIECE_SPLIT" ? quantityText.split("，")[0]?.trim() || null : null,
      packCountInput: measurementMode === "CASE_AND_WEIGHT" ? String(caseMatch?.[1] || "") : "",
      quantityPiece: measurementMode === "PIECE_SPLIT" ? String(pieceMatch?.[1] || "") : "",
      weightPerPieceKg: null,
      lineWeightTon: item.weight != null ? String(item.weight) : "",
      remark: item.remark || "",
      isManual: false,
    };
  });
}

function resolveMappedCustomerName(
  contract?: ContractDetail | null,
  fallbackBuyerName?: string | null
) {
  return String(contract?.buyerName || contract?.customerName || fallbackBuyerName || "").trim();
}

function resolveMappedConsigneeName(
  contract?: ContractDetail | null,
  fallbackBuyerName?: string | null
) {
  return String(contract?.customerName || fallbackBuyerName || "").trim();
}

function resolveMappedConsigneePhone(contract?: ContractDetail | null) {
  return String(contract?.customerPhone || "").trim();
}

function resolveMappedShipperName(contract?: ContractDetail | null) {
  return String(contract?.sellerName || "").trim() || DEFAULT_SHIPPER_NAME;
}

function normalizeLookupText(value: string | null | undefined) {
  return String(value || "").trim();
}

export default function CreateDeliveryOrderPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sourceOrders, setSourceOrders] = useState<LoadingOrderDetail[]>([]);
  const [sourceContract, setSourceContract] = useState<ContractDetail | null>(null);
  const [customerNameSnapshot, setCustomerNameSnapshot] = useState("");
  const [consigneeName, setConsigneeName] = useState("");
  const [consigneePhone, setConsigneePhone] = useState("");
  const [consigneeAddress, setConsigneeAddress] = useState("");
  const [driverName, setDriverName] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [truckPlate, setTruckPlate] = useState("");
  const [transportLookupKey, setTransportLookupKey] = useState("");
  const [remark, setRemark] = useState("以实际过磅重量为准");
  const [items, setItems] = useState<DraftItem[]>([]);

  const loadingOrderIds = useMemo(() => {
    const raw = searchParams.get("loadingOrderIds") || "";
    return Array.from(
      new Set(
        raw
          .split(",")
          .map((item) => Number(item))
          .filter((item) => Number.isInteger(item) && item > 0)
      )
    );
  }, [searchParams]);

  const selectedItemIds = useMemo(() => {
    const raw = searchParams.get("selectedItemIds") || "";
    return new Set(
      raw
        .split(",")
        .map((item) => Number(item))
        .filter((item) => Number.isInteger(item) && item > 0)
    );
  }, [searchParams]);

  const contractId = useMemo(() => {
    const raw = Number(searchParams.get("contractId") || 0);
    return Number.isInteger(raw) && raw > 0 ? raw : null;
  }, [searchParams]);

  const holdOrderId = useMemo(() => {
    const raw = Number(searchParams.get("holdOrderId") || 0);
    return Number.isInteger(raw) && raw > 0 ? raw : null;
  }, [searchParams]);

  useEffect(() => {
    const loadSourceOrders = async () => {
      try {
        setLoading(true);
        if (loadingOrderIds.length > 0) {
          const rows = await Promise.all(
            loadingOrderIds.map(async (id) => {
              const res = await fetch(`/api/loading-orders/${id}`, { cache: "no-store" });
              const json = await res.json().catch(() => ({}));
              if (!res.ok || json?.ok === false || !json?.order) {
                throw new Error(json?.msg || "装车单加载失败");
              }
              return json.order as LoadingOrderDetail;
            })
          );

          const filteredRows =
            selectedItemIds.size > 0
              ? rows.map((row) => ({
                  ...row,
                  items: row.items.filter((item) => selectedItemIds.has(item.id)),
                }))
              : rows;

          const loadingContractIds = Array.from(
            new Set(
              filteredRows
                .flatMap((row) => [
                  Number(row.contractOrderId || 0),
                  ...row.items.map((item) => Number(item.sourceContractId || 0)),
                ])
                .filter((id) => Number.isInteger(id) && id > 0)
            )
          );
          let mappedContract: ContractDetail | null = null;

          if (loadingContractIds.length === 1) {
            const contractRes = await fetch(`/api/contracts/${loadingContractIds[0]}`, {
              cache: "no-store",
            });
            const contractJson = await contractRes.json().catch(() => ({}));
            if (!contractRes.ok || contractJson?.ok === false || !contractJson?.order) {
              throw new Error(contractJson?.msg || "合同加载失败");
            }
            mappedContract = contractJson.order as ContractDetail;
          }

          setSourceOrders(filteredRows);
          setSourceContract(mappedContract);
          setCustomerNameSnapshot(
            resolveMappedCustomerName(mappedContract, filteredRows[0]?.buyerNameSnapshot)
          );
          setConsigneeName(
            resolveMappedConsigneeName(mappedContract, filteredRows[0]?.buyerNameSnapshot)
          );
          setConsigneePhone(resolveMappedConsigneePhone(mappedContract));
          setItems(mergeLoadingOrders(filteredRows));
          return;
        }

        if (contractId) {
          const res = await fetch(`/api/contracts/${contractId}`, { cache: "no-store" });
          const json = await res.json().catch(() => ({}));
          if (!res.ok || json?.ok === false || !json?.order) {
            throw new Error(json?.msg || "合同加载失败");
          }
          const contract = json.order as ContractDetail;
          setSourceOrders([]);
          setSourceContract(contract);
          setCustomerNameSnapshot(resolveMappedCustomerName(contract));
          setConsigneeName(resolveMappedConsigneeName(contract));
          setConsigneePhone(resolveMappedConsigneePhone(contract));
          setItems(buildDraftItemsFromContract(contract));
          return;
        }

        setSourceOrders([]);
        setSourceContract(null);
        setCustomerNameSnapshot("");
        setConsigneeName("");
        setConsigneePhone("");
        setItems([]);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "来源数据加载失败");
      } finally {
        setLoading(false);
      }
    };

    void loadSourceOrders();
  }, [contractId, loadingOrderIds, selectedItemIds]);

  useEffect(() => {
    if (loading) return;

    const nextTruckPlate = normalizeLookupText(truckPlate);
    const nextDriverPhone = normalizeLookupText(driverPhone);
    const nextDriverName = normalizeLookupText(driverName);

    let source: "truckPlate" | "driverPhone" | "driverName" | null = null;
    let sourceValue = "";
    if (nextTruckPlate && (!nextDriverPhone || !nextDriverName)) {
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
        const query = new URLSearchParams();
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

        if (source !== "truckPlate" && profile.truckPlate && !normalizeLookupText(truckPlate)) {
          setTruckPlate(profile.truckPlate);
        }
        if (source !== "driverPhone" && profile.driverPhone && !normalizeLookupText(driverPhone)) {
          setDriverPhone(profile.driverPhone);
        }
        if (source !== "driverName" && profile.driverName && !normalizeLookupText(driverName)) {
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
  }, [driverName, driverPhone, loading, transportLookupKey, truckPlate]);

  const updateItem = (id: string, patch: Partial<DraftItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const addManualItem = () => {
    setItems((prev) => [...prev, createManualItem(prev.length + 1)]);
  };

  const totals = useMemo(() => {
    const totalWeightTon = items.reduce(
      (sum, item) => sum + (toPositiveNumber(item.lineWeightTon) || 0),
      0
    );
    return {
      totalWeightTon: totalWeightTon > 0 ? Math.round(totalWeightTon * 1000) / 1000 : null,
    };
  }, [items]);

  const resolvedContractId = useMemo(() => {
    if (contractId) return contractId;
    const contractIds = Array.from(
      new Set(
        items
          .map((item) => item.sourceContractId)
          .filter((value): value is number => Number.isInteger(value) && value > 0)
      )
    );
    return contractIds.length === 1 ? contractIds[0] : null;
  }, [contractId, items]);

  const sourceContractNoSnapshot = useMemo(() => {
    const contractNos = Array.from(
      new Set(
        items.map((item) => String(item.sourceContractNoSnapshot || "").trim()).filter(Boolean)
      )
    );
    if (contractNos.length === 0) return sourceContract?.contractNo || null;
    return contractNos.join("、");
  }, [items, sourceContract]);

  const mappedShipperName = useMemo(
    () => resolveMappedShipperName(sourceContract),
    [sourceContract]
  );

  const sourceItemContractIds = useMemo(
    () =>
      Array.from(
        new Set(
          items
            .map((item) => item.sourceContractId)
            .filter((value): value is number => Number.isInteger(value) && value > 0)
        )
      ),
    [items]
  );
  const hasMultipleContracts = sourceItemContractIds.length > 1;

  useEffect(() => {
    if (loading || !hasMultipleContracts) return;
    toast.error("严格单合同发货：当前装车商品包含多个合同，请按合同分别生成发货单");
    router.replace(
      loadingOrderIds.length === 1
        ? `/favorites/loading-orders/${loadingOrderIds[0]}`
        : "/favorites/loading-orders"
    );
  }, [hasMultipleContracts, loading, loadingOrderIds, router]);

  const handleSubmit = async () => {
    if (saving) return;
    if (loadingOrderIds.length === 0 && !contractId) {
      toast.error("请先选择来源合同或装车单");
      return;
    }
    if (hasMultipleContracts) {
      toast.error("严格单合同发货：当前装车商品包含多个合同，请按合同分别生成发货单");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/delivery-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contractId: resolvedContractId,
          holdOrderId,
          loadingOrderIds,
          contractNoSnapshot:
            sourceContract?.contractNo ||
            (sourceOrders.length > 0 ? sourceContractNoSnapshot || null : null),
          buyerNameSnapshot:
            sourceContract?.buyerName ||
            sourceContract?.customerName ||
            (sourceOrders.length > 0 ? sourceOrders[0]?.buyerNameSnapshot || null : null),
          customerNameSnapshot: customerNameSnapshot.trim() || null,
          consigneeName: consigneeName.trim(),
          consigneePhone: consigneePhone.trim(),
          consigneeAddress: consigneeAddress.trim() || null,
          driverName: driverName.trim() || null,
          driverPhone: driverPhone.trim(),
          truckPlate: truckPlate.trim(),
          remark: remark.trim() || null,
          items: items.map((item) => ({
            sourceLoadingOrderItemId: item.sourceLoadingOrderItemId,
            productId: item.productId,
            sourceContractId: item.sourceContractId,
            sourceContractNoSnapshot: item.sourceContractNoSnapshot,
            sourceBuyerNameSnapshot: item.sourceBuyerNameSnapshot,
            key: item.key,
            productNameSnapshot: item.productNameSnapshot,
            productType: item.productType,
            measurementMode: item.measurementMode,
            specSnapshot: item.specSnapshot,
            warehouseSnapshot: item.warehouseSnapshot,
            packCountPerUnit: isPieceSplitMode(item)
              ? formatPackCountPerUnit(toPositiveInt(item.packCountInput))
              : null,
            quantityTon: null,
            quantityCase: isCaseAndWeightMode(item)
              ? toPositiveInt(item.packCountInput)
              : isPieceSplitMode(item) &&
                  toPositiveInt(item.quantityPiece) != null &&
                  toPositiveInt(item.packCountInput) != null
                ? Math.floor(Number(item.quantityPiece) / Number(item.packCountInput))
                : null,
            quantityPiece: isPieceSplitMode(item) ? toPositiveInt(item.quantityPiece) : null,
            weightPerPieceKg: item.weightPerPieceKg,
            lineWeightTon: toPositiveNumber(item.lineWeightTon),
            remark: item.remark.trim() || null,
          })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order?.id) {
        throw new Error(json?.msg || "创建失败");
      }

      toast.success("发货单创建成功");
      router.replace(`/favorites/delivery-orders/${json.order.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "创建失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="space-y-3 md:hidden">
            <div>
              <h1 className="text-2xl font-extrabold text-gray-900">生成发货单</h1>
              <div className="mt-1 text-sm text-gray-500">
                根据合同或装车单整理手机端可编辑的发货抬头与明细。
              </div>
            </div>
            <Button
              variant="outline"
              onClick={() =>
                router.push(
                  contractId
                    ? `/favorites/contracts/${contractId}`
                    : loadingOrderIds.length > 0
                      ? "/favorites/loading-orders"
                      : "/favorites/delivery-orders"
                )
              }
              className="h-10 w-full rounded-full px-4 text-sm font-semibold"
            >
              <ChevronLeft className="mr-1.5 h-4 w-4" />
              返回上一步
            </Button>
          </div>
          <div className="hidden items-center justify-between gap-3 md:flex">
            <h1 className="text-3xl font-extrabold text-gray-900">生成发货单</h1>
            <Button
              variant="outline"
              onClick={() =>
                router.push(
                  contractId
                    ? `/favorites/contracts/${contractId}`
                    : loadingOrderIds.length > 0
                      ? "/favorites/loading-orders"
                      : "/favorites/delivery-orders"
                )
              }
              className="h-8 rounded-full px-3 text-xs font-semibold"
            >
              <ChevronLeft className="mr-1 h-3 w-3" />
              返回上一步
            </Button>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        {loading ? (
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载来源数据...
          </div>
        ) : loadingOrderIds.length === 0 && !contractId ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-4 py-16 text-center text-sm text-gray-400 shadow-sm">
            请先从合同、留货单或装车单入口选择来源。
          </div>
        ) : hasMultipleContracts ? (
          <div className="rounded-3xl border border-amber-200 bg-amber-50 px-4 py-16 text-center text-sm text-amber-800 shadow-sm">
            当前来源包含多个合同，系统已切换为严格单合同发货。请回到装车单按合同分别生成发货单。
          </div>
        ) : (
          <div className="space-y-5">
            {resolvedContractId ? (
              <DocumentFlowSection
                docType="contract"
                docId={resolvedContractId}
                previewTarget="delivery"
              />
            ) : null}
            <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
                <div>
                  <div className="text-base font-bold text-gray-900">发货抬头信息</div>
                  <div className="mt-1 text-sm text-gray-500">
                    客户名称按合同需方带出，收货信息默认取客户联系人，可继续修改。
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-gray-100 px-3 py-1 font-medium text-gray-600">
                    明细 {items.length} 行
                  </span>
                  <span className="rounded-full bg-gray-100 px-3 py-1 font-medium text-gray-600">
                    总重 {totals.totalWeightTon != null ? `${totals.totalWeightTon} 吨` : "待填写"}
                  </span>
                </div>
              </div>
              <div className="mt-4 space-y-4">
                <section className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
                  <div className="text-sm font-semibold text-gray-900">基础信息</div>
                  <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.9fr)]">
                    <div className="rounded-2xl border border-gray-200 bg-white/80 p-4">
                      <div className="text-xs font-semibold tracking-wide text-gray-500">
                        单据信息
                      </div>
                      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
                          <div className="text-xs text-gray-500">发货单位</div>
                          <div className="mt-1 text-sm font-medium text-gray-900">
                            {mappedShipperName}
                          </div>
                        </div>
                        <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
                          <div className="text-xs text-gray-500">来源单据</div>
                          <div className="mt-1 text-sm font-medium text-gray-900">
                            {sourceOrders.length > 0
                              ? `装车单 ${sourceOrders.length} 张`
                              : `合同 ${sourceContract?.contractNo || "—"}`}
                          </div>
                        </div>
                        <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3 md:col-span-2">
                          <div className="text-xs text-gray-500">合同编号</div>
                          <div className="mt-1 text-sm font-medium text-gray-900">
                            {sourceContractNoSnapshot || "—"}
                          </div>
                        </div>
                        <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3 md:col-span-2">
                          <div className="text-xs text-gray-500">发货时间</div>
                          <div className="mt-1 text-sm font-medium text-gray-900">
                            系统默认按创建时刻生成
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-gray-200 bg-white/80 p-4">
                      <div className="text-xs font-semibold tracking-wide text-gray-500">
                        客户信息
                      </div>
                      <div className="mt-3 space-y-3">
                        <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
                          <div className="text-xs text-gray-500">客户名称</div>
                          <div className="mt-1 text-sm font-medium text-gray-900">
                            {customerNameSnapshot || "—"}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-4 py-3">
                            <div className="text-xs text-gray-500">默认收货人</div>
                            <div className="mt-1 text-sm font-medium text-gray-900">
                              {consigneeName || "待补充"}
                            </div>
                          </div>
                          <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-4 py-3">
                            <div className="text-xs text-gray-500">默认联系电话</div>
                            <div className="mt-1 text-sm font-medium text-gray-900">
                              {consigneePhone || "待补充"}
                            </div>
                          </div>
                        </div>
                        <div className="rounded-2xl bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-800">
                          这里只做合同信息预览。实际收货人、电话、地址请以下方“收货信息”为准。
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
                  <div className="text-sm font-semibold text-gray-900">收货与运输</div>
                  <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
                    <div className="rounded-2xl border border-gray-200 bg-white/80 p-4">
                      <div className="text-xs font-semibold tracking-wide text-gray-500">
                        收货信息
                      </div>
                      <div className="mt-3 grid grid-cols-1 gap-3">
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <label className="block">
                            <div className="mb-1 text-xs text-gray-500">收货人</div>
                            <input
                              value={consigneeName}
                              onChange={(e) => setConsigneeName(e.target.value)}
                              placeholder="填写收货人"
                              className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                            />
                          </label>
                          <label className="block">
                            <div className="mb-1 text-xs text-gray-500">收货电话</div>
                            <input
                              value={consigneePhone}
                              onChange={(e) => setConsigneePhone(e.target.value)}
                              placeholder="填写收货电话"
                              className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                            />
                          </label>
                        </div>
                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">收货地址</div>
                          <input
                            value={consigneeAddress}
                            onChange={(e) => setConsigneeAddress(e.target.value)}
                            placeholder="填写收货地址"
                            className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-gray-200 bg-white/80 p-4">
                      <div className="text-xs font-semibold tracking-wide text-gray-500">
                        运输信息
                      </div>
                      <div className="mt-3 grid grid-cols-1 gap-3">
                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">车号</div>
                          <input
                            value={truckPlate}
                            onChange={(e) => setTruckPlate(e.target.value)}
                            placeholder="填写车号"
                            className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                          />
                        </label>
                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">司机姓名</div>
                          <input
                            value={driverName}
                            onChange={(e) => setDriverName(e.target.value)}
                            placeholder="可不填"
                            className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                          />
                        </label>
                        <label className="block">
                          <div className="mb-1 text-xs text-gray-500">司机电话</div>
                          <input
                            value={driverPhone}
                            onChange={(e) => setDriverPhone(e.target.value)}
                            placeholder="必填"
                            className="h-11 w-full rounded-2xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-gray-900"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
                  <div className="text-sm font-semibold text-gray-900">备注</div>
                  <label className="mt-3 block">
                    <div className="mb-1 text-xs text-gray-500">发货备注</div>
                    <textarea
                      value={remark}
                      onChange={(e) => setRemark(e.target.value)}
                      placeholder="填写备注"
                      rows={3}
                      className="w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm outline-none focus:border-gray-900"
                    />
                  </label>
                </section>
              </div>
            </div>

            <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-base font-bold text-gray-900">发货明细</div>
                  <div className="mt-1 text-sm text-gray-500">
                    来源装车明细可继续补行编辑，口径与详情页保持一致。
                  </div>
                </div>
              </div>
              <div className="mt-4 space-y-3">
                {items.map((item, index) => {
                  const isPieceSplit = isPieceSplitMode(item);
                  const isCaseAndWeight = isCaseAndWeightMode(item);
                  const isWeightOnly = isWeightOnlyMode(item);
                  const perCaseCount = toPositiveInt(item.packCountInput);
                  const quantityPreview = formatShipmentQuantity({
                    measurementMode: item.measurementMode,
                    productType: item.productType,
                    productName: item.productNameSnapshot,
                    packCountPerUnit: formatPackCountPerUnit(perCaseCount),
                    quantityPiece: isPieceSplit ? toPositiveInt(item.quantityPiece) : null,
                    quantityCase: isCaseAndWeight ? toPositiveInt(item.packCountInput) : null,
                    quantityTon:
                      isCaseAndWeight || isWeightOnly ? toPositiveNumber(item.lineWeightTon) : null,
                    showTotalPiece: true,
                  });

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-gray-200 bg-gray-50/40 p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          {item.isManual ? (
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                              <input
                                value={item.productNameSnapshot}
                                onChange={(e) =>
                                  updateItem(item.id, {
                                    productNameSnapshot: e.target.value,
                                    key: item.key.startsWith("manual-")
                                      ? `manual-${index + 1}-${e.target.value.trim() || "item"}`
                                      : item.key,
                                  })
                                }
                                placeholder="商品名称"
                                className="h-10 rounded-2xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900"
                              />
                              <input
                                value={item.specSnapshot || ""}
                                onChange={(e) =>
                                  updateItem(item.id, { specSnapshot: e.target.value })
                                }
                                placeholder="规格"
                                className="h-10 rounded-2xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900"
                              />
                              <input
                                value={item.warehouseSnapshot || ""}
                                onChange={(e) =>
                                  updateItem(item.id, { warehouseSnapshot: e.target.value })
                                }
                                placeholder="仓库/备注来源，可空"
                                className="h-10 rounded-2xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900 md:col-span-2"
                              />
                            </div>
                          ) : (
                            <>
                              <div className="text-sm font-semibold text-gray-900">
                                {item.productNameSnapshot}
                              </div>
                              <div className="mt-1 text-sm text-gray-600">
                                {item.specSnapshot || "—"}
                              </div>
                              <div className="mt-1 text-xs text-gray-500">
                                {item.warehouseSnapshot || "—"}
                              </div>
                            </>
                          )}
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => removeItem(item.id)}
                          className="h-9 rounded-full px-3 text-xs font-semibold text-red-500 hover:text-red-600"
                        >
                          <Trash2 className="mr-1 h-3.5 w-3.5" />
                          删除
                        </Button>
                      </div>

                      <div
                        className={`mt-3 grid grid-cols-1 gap-3 ${
                          isWeightOnly
                            ? "sm:grid-cols-1"
                            : isCaseAndWeight
                              ? "sm:grid-cols-2"
                              : "sm:grid-cols-3"
                        }`}
                      >
                        {!isWeightOnly ? (
                          <label className="block">
                            <div className="mb-1 text-[11px] font-medium tracking-wide text-gray-500">
                              {isCaseAndWeight ? "件数" : "每件支数"}
                            </div>
                            <div className="relative">
                              <input
                                value={item.packCountInput}
                                onChange={(e) =>
                                  updateItem(item.id, {
                                    packCountInput: e.target.value.replace(/[^\d]/g, ""),
                                  })
                                }
                                placeholder={isCaseAndWeight ? "填写件数" : "填写每件多少支"}
                                className="h-10 w-full rounded-2xl border border-gray-200 bg-white px-3 pr-16 text-sm outline-none focus:border-gray-900"
                              />
                              <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-gray-500">
                                {isCaseAndWeight ? "件" : "支/件"}
                              </div>
                            </div>
                          </label>
                        ) : null}
                        {isPieceSplit ? (
                          <label className="block">
                            <div className="mb-1 text-[11px] font-medium tracking-wide text-gray-500">
                              总支数
                            </div>
                            <div className="relative">
                              <input
                                value={item.quantityPiece}
                                onChange={(e) =>
                                  updateItem(item.id, {
                                    quantityPiece: e.target.value.replace(/[^\d]/g, ""),
                                  })
                                }
                                placeholder="填写总支数"
                                className="h-10 w-full rounded-2xl border border-gray-200 bg-white px-3 pr-10 text-sm outline-none focus:border-gray-900"
                              />
                              <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-gray-500">
                                支
                              </div>
                            </div>
                          </label>
                        ) : null}
                        <label className="block">
                          <div className="mb-1 text-[11px] font-medium tracking-wide text-gray-500">
                            重量
                          </div>
                          <div className="relative">
                            <input
                              value={item.lineWeightTon}
                              onChange={(e) =>
                                updateItem(item.id, { lineWeightTon: e.target.value })
                              }
                              placeholder="填写重量"
                              className="h-10 w-full rounded-2xl border border-gray-200 bg-white px-3 pr-10 text-sm outline-none focus:border-gray-900"
                            />
                            <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-gray-500">
                              吨
                            </div>
                          </div>
                        </label>
                      </div>

                      <div className="mt-2 text-xs text-gray-500">
                        {quantityPreview === "数量未填写"
                          ? isCaseAndWeight
                            ? "可只填写吨数，也可同时填写件数和吨数"
                            : isWeightOnly
                              ? "只填写吨数即可"
                              : "输入总支数后自动拆分件+支"
                          : quantityPreview}
                      </div>

                      <input
                        value={item.remark}
                        onChange={(e) => updateItem(item.id, { remark: e.target.value })}
                        placeholder="本行备注"
                        className="mt-3 h-10 w-full rounded-2xl border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-900"
                      />
                    </div>
                  );
                })}
                <Button
                  type="button"
                  variant="outline"
                  onClick={addManualItem}
                  className="h-10 rounded-full px-4 text-sm font-semibold"
                >
                  <Plus className="mr-1 h-4 w-4" />
                  增加一行
                </Button>
              </div>

              <div className="mt-4 rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3">
                <div className="text-xs font-semibold tracking-wide text-gray-500">汇总</div>
                <div className="mt-1 text-sm font-semibold text-gray-900">
                  总重量：{totals.totalWeightTon != null ? `${totals.totalWeightTon}吨` : "—"}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-3 border-t border-gray-100 pt-4">
                <Button
                  onClick={handleSubmit}
                  disabled={saving}
                  className="h-10 rounded-full bg-gray-900 px-5 text-sm font-semibold text-white hover:bg-black disabled:bg-gray-300"
                >
                  {saving ? "创建中..." : "创建发货单"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => router.push("/favorites/hold-orders")}
                  className="h-10 rounded-full px-5 text-sm font-semibold"
                >
                  返回选择来源
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
