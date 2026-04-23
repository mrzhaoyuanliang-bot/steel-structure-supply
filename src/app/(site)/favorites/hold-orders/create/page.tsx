// src/app/(site)/favorites/hold-orders/create/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Loader2, Plus, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import type { ContractDetail } from "@/types/contract";
import type { HoldOrderDetail } from "@/types/hold-order";

type ContractSourceResponse = {
  id: number;
  sourceFavoriteListId: number | null;
  contractNo: string;
  buyerName: string | null;
  items?: ContractDetail["items"];
};

type ManualHoldRow = {
  localId: string;
  productId: number | null;
  key: string;
  productNameSnapshot: string;
  originalSpecSnapshot: string;
  specSnapshot: string;
  warehouseSnapshot: string;
  packCountPerUnit: string;
  quantityTon: string;
  quantityCase: string;
  quantityPiece: string;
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
  const patch: Partial<ManualHoldRow> = {};

  if (field === "quantityTon") patch.quantityTon = nextValue;
  if (field === "quantityCase") patch.quantityCase = nextValue;
  if (field === "quantityPiece") patch.quantityPiece = nextValue;

  if (shouldClearOthers) {
    if (field !== "quantityTon") patch.quantityTon = "";
    if (field !== "quantityCase") patch.quantityCase = "";
    if (field !== "quantityPiece") patch.quantityPiece = "";
  }

  return patch;
}

function makeLocalId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function CreateHoldOrderPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const contractId = Number(searchParams.get("contractId") || 0);
  const supplementMode = searchParams.get("mode") === "supplement";
  const supplementLoadingOrderId = Number(searchParams.get("loadingOrderId") || 0);
  const sourceHoldOrderId = Number(searchParams.get("sourceHoldOrderId") || 0);
  const supplementItemKey = String(searchParams.get("itemKey") || "").trim();
  const supplementProductName = String(searchParams.get("productName") || "").trim();
  const supplementSpec = String(searchParams.get("spec") || "").trim();
  const supplementWarehouse = String(searchParams.get("warehouse") || "").trim();
  const supplementQuantityTon = normalizeNumberText(searchParams.get("quantityTon") || "");
  const supplementQuantityCase = normalizeNumberText(searchParams.get("quantityCase") || "");
  const supplementQuantityPiece = normalizeNumberText(searchParams.get("quantityPiece") || "");
  const supplementFactoryName = String(searchParams.get("factoryName") || "").trim();
  const supplementRemark = String(searchParams.get("remark") || "").trim();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [contract, setContract] = useState<ContractSourceResponse | null>(null);
  const [factoryName, setFactoryName] = useState("");
  const [supplierNameSnapshot, setSupplierNameSnapshot] = useState("");
  const [remark, setRemark] = useState("");
  const [rows, setRows] = useState<ManualHoldRow[]>([]);

  useEffect(() => {
    const run = async () => {
      if (!Number.isInteger(contractId) || contractId <= 0) {
        toast.error("合同参数无效");
        router.replace("/favorites/contracts");
        return;
      }

      try {
        setLoading(true);
        const [res, sourceHoldRes] = await Promise.all([
          fetch(`/api/contracts/${contractId}`, { cache: "no-store" }),
          supplementMode && Number.isInteger(sourceHoldOrderId) && sourceHoldOrderId > 0
            ? fetch(`/api/hold-orders/${sourceHoldOrderId}`, { cache: "no-store" })
            : Promise.resolve(null),
        ]);
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.order) {
          throw new Error(json?.msg || "合同加载失败");
        }

        const order = json.order as ContractSourceResponse;
        const sourceHoldJson = sourceHoldRes ? await sourceHoldRes.json().catch(() => ({})) : null;
        const sourceHoldOrder =
          sourceHoldRes && sourceHoldRes.ok && sourceHoldJson?.ok !== false && sourceHoldJson?.order
            ? (sourceHoldJson.order as HoldOrderDetail)
            : null;
        setContract(order);

        if (order.sourceFavoriteListId && !supplementMode) {
          setRedirecting(true);
          const query = new URLSearchParams({
            listId: String(order.sourceFavoriteListId),
            openHoldOrder: "1",
            contractOrderId: String(contractId),
          });
          router.replace(`/favorites?${query.toString()}`);
          return;
        }

        if (supplementMode) {
          const matchedItem = (order.items || []).find(
            (item) => String(item.key || "").trim() === supplementItemKey
          );
          const sourceHoldItem = sourceHoldOrder?.items.find(
            (item) => String(item.key || "").trim() === supplementItemKey
          );
          setFactoryName(supplementFactoryName || sourceHoldOrder?.factoryName || "");
          setSupplierNameSnapshot(sourceHoldOrder?.supplierNameSnapshot || "");
          setRemark(supplementRemark);
          setRows([
            {
              localId: makeLocalId(),
              productId: sourceHoldItem?.productId ?? matchedItem?.productId ?? null,
              key: supplementItemKey || String(matchedItem?.key || `supplement-${contractId}`),
              productNameSnapshot:
                sourceHoldItem?.productNameSnapshot ||
                supplementProductName ||
                matchedItem?.productName ||
                "",
              originalSpecSnapshot:
                sourceHoldItem?.originalSpecSnapshot ||
                sourceHoldItem?.specSnapshot ||
                supplementSpec ||
                matchedItem?.specDisplay ||
                matchedItem?.spec ||
                "",
              specSnapshot:
                sourceHoldItem?.specSnapshot ||
                supplementSpec ||
                matchedItem?.specDisplay ||
                matchedItem?.spec ||
                "",
              warehouseSnapshot: sourceHoldItem?.warehouseSnapshot || supplementWarehouse,
              packCountPerUnit: sourceHoldItem?.packCountPerUnit || "",
              quantityTon: supplementQuantityTon,
              quantityCase: supplementQuantityCase,
              quantityPiece: supplementQuantityPiece,
            },
          ]);
          return;
        }

        setRows(
          (order.items || []).map((item) => ({
            localId: makeLocalId(),
            productId: item.productId ?? null,
            key: String(item.key || `contract-item-${item.id}`),
            productNameSnapshot: item.productName || "",
            originalSpecSnapshot: item.specDisplay || item.spec || "",
            specSnapshot: item.specDisplay || item.spec || "",
            warehouseSnapshot: "",
            packCountPerUnit: "",
            quantityTon: "",
            quantityCase: "",
            quantityPiece: "",
          }))
        );
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "留货入口打开失败");
        router.replace(`/favorites/contracts/${contractId}`);
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, [
    contractId,
    router,
    sourceHoldOrderId,
    supplementFactoryName,
    supplementItemKey,
    supplementMode,
    supplementProductName,
    supplementQuantityCase,
    supplementQuantityPiece,
    supplementQuantityTon,
    supplementRemark,
    supplementSpec,
    supplementWarehouse,
  ]);

  const selectedCount = useMemo(
    () =>
      rows.filter(
        (row) =>
          normalizeNumberText(row.quantityTon) ||
          normalizeNumberText(row.quantityCase) ||
          normalizeNumberText(row.quantityPiece)
      ).length,
    [rows]
  );

  const updateRow = (localId: string, patch: Partial<ManualHoldRow>) => {
    setRows((prev) =>
      prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item))
    );
  };

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        localId: makeLocalId(),
        productId: null,
        key: `manual-hold-${contractId}-${prev.length + 1}-${Date.now()}`,
        productNameSnapshot: "",
        originalSpecSnapshot: "",
        specSnapshot: "",
        warehouseSnapshot: "",
        packCountPerUnit: "",
        quantityTon: "",
        quantityCase: "",
        quantityPiece: "",
      },
    ]);
  };

  const removeRow = (localId: string) => {
    setRows((prev) => prev.filter((item) => item.localId !== localId));
  };

  const handleSave = async () => {
    if (!contract || saving) return;
    if (!factoryName.trim()) {
      toast.error("请填写留货地点");
      return;
    }

    const items = rows
      .map((row) => ({
        key: row.key.trim() || `manual-hold-${contract.id}-${row.localId}`,
        productId: row.productId,
        productNameSnapshot: row.productNameSnapshot.trim(),
        originalSpecSnapshot: row.originalSpecSnapshot.trim() || row.specSnapshot.trim() || null,
        specSnapshot: row.specSnapshot.trim() || null,
        warehouseSnapshot: row.warehouseSnapshot.trim() || null,
        packCountPerUnit: row.packCountPerUnit.trim() || null,
        quantityTon: row.quantityTon ? Number(row.quantityTon) : null,
        quantityCase: row.quantityCase ? Number(row.quantityCase) : null,
        quantityPiece: row.quantityPiece ? Number(row.quantityPiece) : null,
      }))
      .filter(
        (row) =>
          row.productNameSnapshot &&
          (row.quantityTon != null || row.quantityCase != null || row.quantityPiece != null)
      );

    if (!items.length) {
      toast.error("请至少填写一项留货内容");
      return;
    }

    try {
      setSaving(true);
      const res = await fetch("/api/hold-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listId: null,
          contractOrderId: contract.id,
          sourceHoldOrderId: supplementMode && sourceHoldOrderId > 0 ? sourceHoldOrderId : null,
          isSupplement: supplementMode,
          factoryName: factoryName.trim(),
          supplierNameSnapshot: supplierNameSnapshot.trim() || null,
          remark: remark.trim() || null,
          items,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order?.id) {
        throw new Error(json?.msg || "创建留货单失败");
      }

      if (supplementMode) {
        const inventoryRes = await fetch(`/api/hold-orders/${json.order.id}/create-inventory`, {
          method: "POST",
        });
        const inventoryJson = await inventoryRes.json().catch(() => ({}));
        if (!inventoryRes.ok || inventoryJson?.ok === false) {
          throw new Error(inventoryJson?.msg || "补差留货单已生成，但自动建库存失败");
        }

        toast.success("补差留货单已生成并自动入库");
        if (Number.isInteger(supplementLoadingOrderId) && supplementLoadingOrderId > 0) {
          router.push(`/favorites/loading-orders/${supplementLoadingOrderId}`);
          return;
        }
      } else {
        toast.success("留货单已生成");
      }

      router.push(`/favorites/hold-orders/${json.order.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "创建留货单失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-3xl font-extrabold text-gray-900">
                {supplementMode ? "新建补差留货单" : "新建留货单"}
              </h1>
              <p className="mt-2 text-sm text-gray-500">
                {supplementMode
                  ? "本单用于补齐超留货装车所需库存，默认只生成补差行。"
                  : "手录合同可直接留货，留货内容由你手动填写。"}
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() =>
                router.push(
                  contractId ? `/favorites/contracts/${contractId}` : "/favorites/contracts"
                )
              }
              className="h-9 rounded-full px-4 text-sm font-semibold"
            >
              <ChevronLeft className="mr-1 h-4 w-4" />
              返回合同
            </Button>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        {loading || redirecting ? (
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            {redirecting ? "正在跳转到收藏夹留货..." : "正在加载合同信息..."}
          </div>
        ) : !contract ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center shadow-sm">
            <div className="text-lg font-bold text-gray-900">未找到合同</div>
          </div>
        ) : (
          <div className="space-y-5">
            <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-2xl bg-gray-50 px-4 py-3">
                  <div className="text-xs text-gray-500">合同号</div>
                  <div className="mt-1 text-sm font-semibold text-gray-900">
                    {contract.contractNo}
                  </div>
                </div>
                <div className="rounded-2xl bg-gray-50 px-4 py-3">
                  <div className="text-xs text-gray-500">需方</div>
                  <div className="mt-1 text-sm font-semibold text-gray-900">
                    {contract.buyerName || "—"}
                  </div>
                </div>
                <div className="rounded-2xl bg-gray-50 px-4 py-3">
                  <div className="text-xs text-gray-500">留货项数</div>
                  <div className="mt-1 text-sm font-semibold text-gray-900">{selectedCount} 项</div>
                </div>
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">留货地点</div>
                  <input
                    value={factoryName}
                    onChange={(e) => setFactoryName(e.target.value)}
                    placeholder="填写留货地点，例如：宝升"
                    className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
                  />
                </label>
                <label className="block">
                  <div className="mb-1 text-xs text-gray-500">供应商</div>
                  <input
                    value={supplierNameSnapshot}
                    onChange={(e) => setSupplierNameSnapshot(e.target.value)}
                    placeholder="填写供应商，例如：福旺"
                    className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
                  />
                </label>
                <label className="block md:col-span-1">
                  <div className="mb-1 text-xs text-gray-500">备注</div>
                  <input
                    value={remark}
                    onChange={(e) => setRemark(e.target.value)}
                    placeholder="备注，可不填"
                    className="h-11 w-full rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
                  />
                </label>
              </div>
            </section>

            <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-base font-bold text-gray-900">留货内容</div>
                  <div className="mt-1 text-xs text-gray-500">
                    可基于合同明细填写，也可自行补充行。
                  </div>
                </div>
                <Button
                  variant="outline"
                  onClick={addRow}
                  className="h-9 rounded-full px-4 text-sm font-semibold"
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  添加一行
                </Button>
              </div>

              <div className="mt-4 space-y-3">
                {rows.map((row, index) => (
                  <div key={row.localId} className="rounded-2xl border border-gray-200 p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div className="text-sm font-semibold text-gray-900">第 {index + 1} 行</div>
                      <Button
                        variant="outline"
                        onClick={() => removeRow(row.localId)}
                        className="h-8 rounded-full border-red-200 px-3 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      <input
                        value={row.productNameSnapshot}
                        onChange={(e) =>
                          updateRow(row.localId, { productNameSnapshot: e.target.value })
                        }
                        placeholder="品名"
                        className="h-10 rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                      />
                      <input
                        value={row.originalSpecSnapshot}
                        onChange={(e) =>
                          updateRow(row.localId, { originalSpecSnapshot: e.target.value })
                        }
                        placeholder="合同规格"
                        className="h-10 rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                      />
                      <input
                        value={row.specSnapshot}
                        onChange={(e) => updateRow(row.localId, { specSnapshot: e.target.value })}
                        placeholder="留货规格 / 原料规格"
                        className="h-10 rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                      />
                      <input
                        value={row.warehouseSnapshot}
                        onChange={(e) =>
                          updateRow(row.localId, { warehouseSnapshot: e.target.value })
                        }
                        placeholder="仓库，可不填"
                        className="h-10 rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                      />
                      <input
                        value={row.packCountPerUnit}
                        onChange={(e) =>
                          updateRow(row.localId, { packCountPerUnit: e.target.value })
                        }
                        placeholder="件支信息，可不填"
                        className="h-10 rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                      />
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <input
                        value={row.quantityTon || ""}
                        onChange={(e) =>
                          updateRow(
                            row.localId,
                            buildExclusiveQuantityPatch("quantityTon", e.target.value)
                          )
                        }
                        placeholder="留货吨数"
                        className="h-10 rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                      />
                      <input
                        value={row.quantityCase || ""}
                        onChange={(e) =>
                          updateRow(
                            row.localId,
                            buildExclusiveQuantityPatch("quantityCase", e.target.value)
                          )
                        }
                        placeholder="留货件数"
                        className="h-10 rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                      />
                      <input
                        value={row.quantityPiece || ""}
                        onChange={(e) =>
                          updateRow(
                            row.localId,
                            buildExclusiveQuantityPatch("quantityPiece", e.target.value)
                          )
                        }
                        placeholder="留货支数"
                        className="h-10 rounded-2xl border border-gray-200 px-3 text-sm outline-none focus:border-gray-900"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <div className="flex gap-3">
              <Button
                onClick={handleSave}
                disabled={saving}
                className="h-10 rounded-full bg-gray-900 px-5 text-sm font-semibold text-white hover:bg-black"
              >
                {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                生成留货单
              </Button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
