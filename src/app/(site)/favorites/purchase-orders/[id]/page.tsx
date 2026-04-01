// src/app/(site)/favorites/purchase-orders/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, Loader2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import type { PurchaseOrderDetail } from "@/types/purchase-order";

export default function PurchaseOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<PurchaseOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [supplierNameSnapshot, setSupplierNameSnapshot] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("");
  const [realWeight, setRealWeight] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [taxRate, setTaxRate] = useState("");
  const [amountExclTax, setAmountExclTax] = useState("");
  const [taxAmount, setTaxAmount] = useState("");
  const [amountInclTax, setAmountInclTax] = useState("");

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/purchase-orders/${params.id}`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.order) {
          throw new Error(json?.msg || "进货单加载失败");
        }

        const nextOrder = json.order as PurchaseOrderDetail;
        setOrder(nextOrder);
        setSupplierNameSnapshot(nextOrder.supplierNameSnapshot || "");
        setQuantity(String(nextOrder.quantity || ""));
        setUnit(nextOrder.unit || "");
        setRealWeight(nextOrder.realWeight == null ? "" : String(nextOrder.realWeight));
        setUnitPrice(nextOrder.unitPrice == null ? "" : String(nextOrder.unitPrice));
        setTaxRate(nextOrder.taxRate == null ? "" : String(nextOrder.taxRate));
        setAmountExclTax(nextOrder.amountExclTax == null ? "" : String(nextOrder.amountExclTax));
        setTaxAmount(nextOrder.taxAmount == null ? "" : String(nextOrder.taxAmount));
        setAmountInclTax(nextOrder.amountInclTax == null ? "" : String(nextOrder.amountInclTax));
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "进货单加载失败");
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, [params.id]);

  const handleSave = async () => {
    if (!order || saving) return;
    try {
      setSaving(true);
      const res = await fetch(`/api/purchase-orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierNameSnapshot: supplierNameSnapshot || null,
          quantity: quantity ? Number(quantity) : null,
          unit: unit || null,
          realWeight: realWeight ? Number(realWeight) : null,
          unitPrice: unitPrice ? Number(unitPrice) : null,
          taxRate: taxRate ? Number(taxRate) : null,
          amountExclTax: amountExclTax ? Number(amountExclTax) : null,
          taxAmount: taxAmount ? Number(taxAmount) : null,
          amountInclTax: amountInclTax ? Number(amountInclTax) : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order) {
        throw new Error(json?.msg || "保存进货单失败");
      }

      const nextOrder = json.order as PurchaseOrderDetail;
      setOrder(nextOrder);
      setSupplierNameSnapshot(nextOrder.supplierNameSnapshot || "");
      setQuantity(String(nextOrder.quantity || ""));
      setUnit(nextOrder.unit || "");
      setRealWeight(nextOrder.realWeight == null ? "" : String(nextOrder.realWeight));
      setUnitPrice(nextOrder.unitPrice == null ? "" : String(nextOrder.unitPrice));
      setTaxRate(nextOrder.taxRate == null ? "" : String(nextOrder.taxRate));
      setAmountExclTax(nextOrder.amountExclTax == null ? "" : String(nextOrder.amountExclTax));
      setTaxAmount(nextOrder.taxAmount == null ? "" : String(nextOrder.taxAmount));
      setAmountInclTax(nextOrder.amountInclTax == null ? "" : String(nextOrder.amountInclTax));
      toast.success("进货单已保存");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存进货单失败");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-gray-50 pb-16">
        <div className="gxt-container px-4 py-10 md:px-8">
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载进货单...
          </div>
        </div>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="min-h-screen bg-gray-50 pb-16">
        <div className="gxt-container px-4 py-10 md:px-8">
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center text-sm text-gray-400 shadow-sm">
            未找到进货单。
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container flex items-center justify-between px-4 py-6 md:px-8">
          <h1 className="text-3xl font-extrabold text-gray-900">进货单详情</h1>
          <Button
            variant="outline"
            onClick={() => router.back()}
            className="h-8 rounded-full px-3 text-xs font-semibold"
          >
            <ChevronLeft className="mr-1 h-3 w-3" />
            返回
          </Button>
        </div>
      </div>

      <div className="gxt-container space-y-5 px-4 py-6 md:px-8">
        <DocumentFlowSection docType="purchase" docId={order.id} />

        <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl bg-gray-50 px-4 py-3">
              <div className="text-xs text-gray-500">来源合同</div>
              <div className="mt-1 text-sm font-semibold text-gray-900">
                {order.contractNoSnapshot || "—"}
              </div>
            </div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3">
              <div className="text-xs text-gray-500">来源库存</div>
              <div className="mt-1 text-sm font-semibold text-gray-900">
                {order.inventoryId ? `#${order.inventoryId}` : "—"}
              </div>
            </div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3">
              <div className="text-xs text-gray-500">进货单号</div>
              <div className="mt-1 text-sm font-semibold text-gray-900">
                {order.purchaseNo || "—"}
              </div>
            </div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3">
              <div className="text-xs text-gray-500">产品</div>
              <div className="mt-1 text-sm font-semibold text-gray-900">{order.productName}</div>
            </div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3">
              <div className="text-xs text-gray-500">规格</div>
              <div className="mt-1 text-sm font-semibold text-gray-900">{order.spec || "—"}</div>
            </div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3">
              <div className="text-xs text-gray-500">状态</div>
              <div className="mt-1 text-sm font-semibold text-gray-900">{order.status}</div>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="text-base font-bold text-gray-900">进货信息</div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <input
              value={supplierNameSnapshot}
              onChange={(e) => setSupplierNameSnapshot(e.target.value)}
              placeholder="供应商"
              className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
            />
            <input
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="数量"
              className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
            />
            <input
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="单位，如 吨/支/件"
              className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
            />
            <input
              value={realWeight}
              onChange={(e) => setRealWeight(e.target.value)}
              placeholder="真实重量，后续回填"
              className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
            />
            <input
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              placeholder="单价"
              className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
            />
            <input
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
              placeholder="税率，如 0.13"
              className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
            />
          </div>

          <div className="mt-6 text-base font-bold text-gray-900">财务汇总</div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <input
              value={amountExclTax}
              onChange={(e) => setAmountExclTax(e.target.value)}
              placeholder="不含税金额"
              className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
            />
            <input
              value={taxAmount}
              onChange={(e) => setTaxAmount(e.target.value)}
              placeholder="税额"
              className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
            />
            <input
              value={amountInclTax}
              onChange={(e) => setAmountInclTax(e.target.value)}
              placeholder="含税金额"
              className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
            />
          </div>

          <div className="mt-4 flex gap-3">
            <Button onClick={() => void handleSave()} disabled={saving} className="h-9 rounded-full px-4 text-sm font-semibold">
              {saving ? "保存中..." : "保存进货单"}
            </Button>
          </div>
        </section>
      </div>
    </main>
  );
}
