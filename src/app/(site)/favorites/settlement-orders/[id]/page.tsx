// src/app/(site)/favorites/settlement-orders/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, FileText, Loader2, MoreHorizontal, Trash2 } from "lucide-react";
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
    <>
      <style jsx global>{`
        @media (max-width: 767px) {
          footer {
            display: none !important;
          }
        }
      `}</style>
      <main className="-mt-[68px] min-h-screen bg-gray-50 pt-[60px] pb-28 md:mt-0 md:pt-0 md:pb-16">
        <div className="border-b border-gray-200 bg-white no-print">
          <div className="fixed inset-x-0 top-0 z-[60] grid h-[60px] grid-cols-[40px_1fr_auto] items-center gap-2 border-b border-gray-200 bg-white px-4 md:hidden">
            <button
              type="button"
              onClick={() => router.push("/favorites/settlement-orders")}
              className="flex h-9 w-9 items-center justify-center rounded-full text-gray-950 active:bg-gray-100"
              aria-label="返回结算单列表"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <h1 className="min-w-0 truncate text-center text-xl font-bold tracking-tight text-gray-950">
              结算单详情
            </h1>
            <div className="flex items-center gap-1.5">
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                {order?.status === "DRAFT"
                  ? "草稿"
                  : order?.status === "SETTLED"
                    ? "已结算"
                    : "待确认"}
              </span>
              <button
                type="button"
                className="flex h-8 w-8 items-center justify-center rounded-full text-gray-950 active:bg-gray-100"
                aria-label="更多"
              >
                <MoreHorizontal className="h-[18px] w-[18px]" />
              </button>
            </div>
          </div>
          <div className="gxt-container px-4 py-6 md:px-8">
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
        {order ? (
          <div className="fixed inset-x-0 bottom-0 z-40 rounded-t-[16px] border border-gray-200 bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] md:hidden">
            <div className="grid grid-cols-2 items-start gap-3">
              <button
                type="button"
                onClick={() => router.push("/favorites/settlement-orders")}
                className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950"
              >
                <FileText className="h-[22px] w-[22px]" />
                <span>结算列表</span>
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={!order || deleting}
                className="flex flex-col items-center gap-1.5 text-xs font-medium text-red-600 disabled:text-red-300"
              >
                <Trash2 className="h-[22px] w-[22px]" />
                <span>{deleting ? "处理中" : actionLabel}</span>
              </button>
            </div>
            <div className="mx-auto mt-3.5 h-1.5 w-32 rounded-full bg-black" />
          </div>
        ) : null}
      </main>
    </>
  );
}
