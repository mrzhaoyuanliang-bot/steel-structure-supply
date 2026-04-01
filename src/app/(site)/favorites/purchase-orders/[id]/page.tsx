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

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/purchase-orders/${params.id}`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.order) {
          throw new Error(json?.msg || "进货单加载失败");
        }
        setOrder(json.order as PurchaseOrderDetail);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "进货单加载失败");
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, [params.id]);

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
          <Button variant="outline" onClick={() => router.back()} className="h-8 rounded-full px-3 text-xs font-semibold">
            <ChevronLeft className="mr-1 h-3 w-3" />
            返回
          </Button>
        </div>
      </div>

      <div className="gxt-container space-y-5 px-4 py-6 md:px-8">
        <DocumentFlowSection docType="purchase" docId={order.id} />
        <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl bg-gray-50 px-4 py-3"><div className="text-xs text-gray-500">来源合同</div><div className="mt-1 text-sm font-semibold text-gray-900">{order.contractNoSnapshot || "—"}</div></div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3"><div className="text-xs text-gray-500">来源库存</div><div className="mt-1 text-sm font-semibold text-gray-900">{order.inventoryId ? `#${order.inventoryId}` : "—"}</div></div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3"><div className="text-xs text-gray-500">状态</div><div className="mt-1 text-sm font-semibold text-gray-900">{order.status}</div></div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3"><div className="text-xs text-gray-500">产品</div><div className="mt-1 text-sm font-semibold text-gray-900">{order.productName}</div></div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3"><div className="text-xs text-gray-500">规格</div><div className="mt-1 text-sm font-semibold text-gray-900">{order.spec || "—"}</div></div>
            <div className="rounded-2xl bg-gray-50 px-4 py-3"><div className="text-xs text-gray-500">数量</div><div className="mt-1 text-sm font-semibold text-gray-900">{order.quantity} {order.unit}</div></div>
          </div>
        </section>
      </div>
    </main>
  );
}
