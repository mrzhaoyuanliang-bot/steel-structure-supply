// src/app/(site)/favorites/settlement-orders/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, Copy, Loader2, Trash2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import SettlementOrderEditor from "@/components/favorites/SettlementOrderEditor";
import { Button } from "@/components/ui/button";
import {
  buildSettlementItemText,
  buildSettlementOrderCopyText,
  formatSettlementAmount,
  formatSettlementDate,
  formatSettlementWeight,
  getSettlementStatusLabel,
} from "@/lib/settlement-order-format";
import type { SettlementOrderDetail } from "@/types/settlement-order";

export default function SettlementOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<SettlementOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [copying, setCopying] = useState(false);
  const [deleting, setDeleting] = useState(false);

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

  const handleCopy = async () => {
    if (!order || copying) return;
    try {
      setCopying(true);
      await navigator.clipboard.writeText(buildSettlementOrderCopyText(order));
      toast.success("结算内容已复制");
    } catch {
      toast.error("复制失败");
    } finally {
      setCopying(false);
    }
  };

  const handleDelete = async () => {
    if (!order || deleting) return;
    if (!window.confirm("确认删除这张结算单吗？删除后不可恢复。")) return;
    try {
      setDeleting(true);
      const res = await fetch(`/api/settlement-orders/${order.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "删除失败");
      }
      toast.success("结算单已删除");
      router.push("/favorites/settlement-orders");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="hidden items-center justify-between gap-3 md:flex">
            <h1 className="text-3xl font-extrabold text-gray-900">结算单详情</h1>
            <Button
              variant="outline"
              onClick={() => router.push("/favorites/settlement-orders")}
              className="h-8 rounded-full px-3 text-xs font-semibold"
            >
              <ChevronLeft className="mr-1 h-3 w-3" />
              返回结算单列表
            </Button>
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
            <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap gap-3">
                <Button
                  onClick={handleCopy}
                  disabled={copying}
                  className="h-9 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-black disabled:bg-gray-300"
                >
                  <Copy className="mr-1.5 h-4 w-4" />
                  {copying ? "复制中..." : "复制内容"}
                </Button>
                <Button
                  variant="outline"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="h-9 rounded-full border-red-200 px-4 text-sm font-semibold text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="mr-1.5 h-4 w-4" />
                  {deleting ? "删除中..." : "删除"}
                </Button>
              </div>

              <div className="mt-5 border-t border-gray-100 pt-5">
                <div className="text-2xl font-bold text-gray-900">天津市钢信通结算单</div>
                <div className="mt-2 text-lg font-semibold text-gray-700">单号：{order.settlementNo}</div>
                <div className="mt-2 flex flex-wrap gap-4 text-sm text-gray-500">
                  <span>来源合同：{order.contractNo || "—"}</span>
                  <span>日期：{formatSettlementDate(order.createdAt)}</span>
                </div>

                <div className="mt-6 space-y-2">
                  <div className="text-base font-semibold text-gray-900">客户信息</div>
                  <div className="border-b border-dashed border-gray-300" />
                  <div className="space-y-3">
                    <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">客户名称：{order.customerName || ""}</div>
                    <div className="rounded-2xl bg-gray-50 px-4 py-3 text-gray-700">联系电话：{order.customerPhone || ""}</div>
                  </div>
                </div>

                <div className="mt-6 border-b border-dashed border-gray-300" />

                <div className="mt-5 space-y-3">
                  {order.items.map((item, index) => (
                    <div key={item.id} className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-4">
                      <div className="text-base font-semibold text-gray-900">
                        {index + 1}. {item.productName} {item.spec || ""}
                      </div>
                      <div className="mt-3 text-sm text-gray-700">{buildSettlementItemText(item)}</div>
                      <div className="mt-3 flex flex-wrap gap-4 text-xs text-gray-500">
                        <span>价格口径：{item.priceMode === "EXCLUDED" ? "不含税" : item.priceMode === "INCLUDED" ? "含税" : "—"}</span>
                        <span>税率：{item.taxRate ?? "—"}</span>
                        <span>合同价：{item.contractPrice ?? "—"}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 rounded-2xl bg-gray-900 px-4 py-4 text-sm text-white">
                  合计重量：{formatSettlementWeight(order.totalWeight)} ｜ 合计金额：{formatSettlementAmount(order.totalAmount)} ｜ 状态：{getSettlementStatusLabel(order.status)}
                </div>
              </div>
            </div>

            <SettlementOrderEditor order={order} onSaved={setOrder} />
          </div>
        )}
      </div>
    </main>
  );
}
