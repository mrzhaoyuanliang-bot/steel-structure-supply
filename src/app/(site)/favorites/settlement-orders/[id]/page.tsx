// src/app/(site)/favorites/settlement-orders/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, Loader2, Trash2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import SettlementOrderEditor from "@/components/favorites/SettlementOrderEditor";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";
import { Button } from "@/components/ui/button";
import type { SettlementOrderDetail } from "@/types/settlement-order";

export default function SettlementOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<SettlementOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const actionLabel = order?.status === "DRAFT" ? "删除草稿" : "反结算";

  useEffect(() => {
    const loadOrder = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/settlement-orders/${params.id}`, { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/favorites");
          return;
        }
        if (res.status === 403) {
          toast.error("当前账号未开通留货清单");
          router.replace("/favorites");
          return;
        }
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.order) {
          throw new Error(json?.msg || "加载失败");
        }
        setOrder(json.order as SettlementOrderDetail);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "加载失败");
      } finally {
        setLoading(false);
      }
    };

    void loadOrder();
  }, [params.id, router]);

  const handleDelete = async () => {
    if (!order || deleting) return;
    const isDraft = order.status === "DRAFT";
    const confirmText = isDraft
      ? "确认删除这张草稿结算单吗？删除后不可恢复。"
      : "确认反结算这张结算单吗？反结算后会释放对应发货链路。";
    if (!window.confirm(confirmText)) return;

    try {
      setDeleting(true);
      const res = await fetch(
        isDraft
          ? `/api/settlement-orders/${order.id}`
          : `/api/settlement-orders/${order.id}?action=reverse-settlement`,
        { method: isDraft ? "DELETE" : "POST" }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || (isDraft ? "删除失败" : "反结算失败"));
      }
      toast.success(isDraft ? "结算草稿已删除" : "结算单已反结算");
      const deliveryOrderId = Number(json?.data?.deliveryOrderId || 0);
      if (!isDraft && Number.isInteger(deliveryOrderId) && deliveryOrderId > 0) {
        router.push(`/favorites/delivery-orders/${deliveryOrderId}`);
        return;
      }
      router.push("/favorites/settlement-orders");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : `${actionLabel}失败`);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white no-print">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="md:hidden space-y-3">
            <h1 className="text-2xl font-extrabold tracking-tight text-gray-900">结算单详情</h1>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => router.push("/favorites/settlement-orders")}
                className="h-9 flex-1 rounded-full px-3 text-sm font-semibold"
              >
                <ChevronLeft className="mr-1 h-4 w-4" />
                返回列表
              </Button>
              <Button
                variant="outline"
                onClick={handleDelete}
                disabled={!order || deleting}
                className="h-9 flex-1 rounded-full border-red-200 px-3 text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                <Trash2 className="mr-1.5 h-4 w-4" />
                {deleting ? "处理中..." : actionLabel}
              </Button>
            </div>
          </div>

          <div className="hidden md:flex items-center justify-between gap-3">
            <h1 className="text-3xl font-extrabold text-gray-900">结算单详情</h1>
            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={() => router.push("/favorites/settlement-orders")}
                className="h-9 rounded-full px-4 text-sm font-semibold"
              >
                <ChevronLeft className="mr-1 h-4 w-4" />
                返回结算单列表
              </Button>
              <Button
                variant="outline"
                onClick={handleDelete}
                disabled={!order || deleting}
                className="h-9 rounded-full border-red-200 px-4 text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                <Trash2 className="mr-1.5 h-4 w-4" />
                {deleting ? "处理中..." : actionLabel}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        {loading ? (
          <div className="flex items-center justify-center gap-3 rounded-3xl border border-gray-200 bg-white py-16 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载结算单...
          </div>
        ) : !order ? (
          <div className="rounded-3xl border border-dashed border-gray-200 bg-white px-4 py-16 text-center text-sm text-gray-400 shadow-sm">
            未找到该结算单。
          </div>
        ) : (
          <div className="space-y-5">
            <DocumentFlowSection docType="settlement" docId={order.id} />
            <SettlementOrderEditor order={order} onSaved={setOrder} />
          </div>
        )}
      </div>
    </main>
  );
}
