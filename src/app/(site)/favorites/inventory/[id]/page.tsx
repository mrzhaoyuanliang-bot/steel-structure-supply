// src/app/(site)/favorites/inventory/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, Loader2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import type { InventoryDetail } from "@/types/inventory";

export default function InventoryDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [inventory, setInventory] = useState<InventoryDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [converting, setConverting] = useState(false);
  const [creatingPurchaseOrder, setCreatingPurchaseOrder] = useState(false);
  const [targetSpec, setTargetSpec] = useState("");
  const [convertQuantity, setConvertQuantity] = useState("");
  const [lossQuantity, setLossQuantity] = useState("0");

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/inventory/${params.id}`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.inventory) {
          throw new Error(json?.msg || "库存加载失败");
        }
        setInventory(json.inventory as InventoryDetail);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "库存加载失败");
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, [params.id]);

  const handleConvert = async () => {
    if (!inventory || converting) return;
    try {
      setConverting(true);
      const res = await fetch("/api/inventory/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inventoryId: inventory.id,
          targetSpec,
          convertQuantity: Number(convertQuantity),
          lossQuantity: Number(lossQuantity || 0),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.inventory?.id) {
        throw new Error(json?.msg || "型号转换失败");
      }
      router.push(`/favorites/inventory/${json.inventory.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "型号转换失败");
    } finally {
      setConverting(false);
    }
  };

  const handleCreatePurchaseOrder = async () => {
    if (!inventory || creatingPurchaseOrder) return;
    try {
      setCreatingPurchaseOrder(true);
      const res = await fetch(`/api/inventory/${inventory.id}/create-purchase-order`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || !json?.order?.id) {
        throw new Error(json?.msg || "生成进货单失败");
      }
      router.push(`/favorites/purchase-orders/${json.order.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "生成进货单失败");
    } finally {
      setCreatingPurchaseOrder(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-gray-50 pb-16">
        <div className="gxt-container px-4 py-10 md:px-8">
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载库存...
          </div>
        </div>
      </main>
    );
  }

  if (!inventory) {
    return (
      <main className="min-h-screen bg-gray-50 pb-16">
        <div className="gxt-container px-4 py-10 md:px-8">
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center text-sm text-gray-400 shadow-sm">
            未找到库存。
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container flex items-center justify-between px-4 py-6 md:px-8">
          <h1 className="text-3xl font-extrabold text-gray-900">库存详情</h1>
          <Button variant="outline" onClick={() => router.back()} className="h-8 rounded-full px-3 text-xs font-semibold">
            <ChevronLeft className="mr-1 h-3 w-3" />
            返回
          </Button>
        </div>
      </div>

      <div className="gxt-container space-y-5 px-4 py-6 md:px-8">
        <DocumentFlowSection docType="inventory" docId={inventory.id} />

        <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl bg-gray-50 px-4 py-3"><div className="text-xs text-gray-500">原规格</div><div className="mt-1 text-sm font-semibold text-gray-900">{inventory.originalSpec || "—"}</div></div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3"><div className="text-xs text-gray-500">当前规格</div><div className="mt-1 text-sm font-semibold text-gray-900">{inventory.currentSpec || "—"}</div></div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3"><div className="text-xs text-gray-500">数量</div><div className="mt-1 text-sm font-semibold text-gray-900">{inventory.quantity} {inventory.unit}</div></div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3"><div className="text-xs text-gray-500">产品</div><div className="mt-1 text-sm font-semibold text-gray-900">{inventory.productName}</div></div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3"><div className="text-xs text-gray-500">品类</div><div className="mt-1 text-sm font-semibold text-gray-900">{inventory.productCategory || "—"}</div></div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3"><div className="text-xs text-gray-500">厚度</div><div className="mt-1 text-sm font-semibold text-gray-900">{inventory.thickness || "—"}</div></div>
          </div>
        </section>

        <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="text-base font-bold text-gray-900">型号转换工具</div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <input value={targetSpec} onChange={(e) => setTargetSpec(e.target.value)} placeholder="目标规格，如 90*1.8" className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900" />
            <input value={convertQuantity} onChange={(e) => setConvertQuantity(e.target.value)} placeholder="转换数量" className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900" />
            <input value={lossQuantity} onChange={(e) => setLossQuantity(e.target.value)} placeholder="损耗数量，默认 0" className="h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900" />
          </div>
          <div className="mt-4 flex gap-3">
            <Button onClick={() => void handleConvert()} disabled={converting} className="h-9 rounded-full px-4 text-sm font-semibold">
              {converting ? "转换中..." : "执行型号转换"}
            </Button>
            <Button variant="outline" onClick={() => void handleCreatePurchaseOrder()} disabled={creatingPurchaseOrder} className="h-9 rounded-full px-4 text-sm font-semibold">
              {creatingPurchaseOrder ? "生成中..." : "生成进货单"}
            </Button>
          </div>
        </section>
      </div>
    </main>
  );
}

