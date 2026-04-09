// src/app/(site)/favorites/loading-orders/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { formatLoadingOrderDateTime } from "@/lib/loading-order-format";
import type { LoadingOrderListRow } from "@/types/loading-order";

export default function LoadingOrdersPage() {
  const router = useRouter();
  const [rows, setRows] = useState<LoadingOrderListRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadRows = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/loading-orders", { cache: "no-store" });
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
      setRows(json?.ok && Array.isArray(json?.items) ? (json.items as LoadingOrderListRow[]) : []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="md:hidden">
            <div className="rounded-[28px] border border-gray-100 bg-gradient-to-b from-white to-gray-50/80 px-5 py-6 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <Button
                  variant="outline"
                  onClick={() => router.push("/me/sales-documents")}
                  className="h-10 rounded-full px-4 text-sm font-semibold shadow-sm"
                >
                  <ChevronLeft className="mr-1.5 h-4 w-4" />
                  返回销售单据
                </Button>
                <div className="rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-gray-500 shadow-sm">
                  装车列表
                </div>
              </div>
              <div className="mt-5 text-center">
                <h1 className="text-[30px] font-extrabold tracking-tight text-gray-900">装车单</h1>
                <p className="mt-2 text-sm text-gray-500">查看合同链路里的装车记录和进度。</p>
              </div>
            </div>
          </div>

          <div className="hidden items-center justify-between gap-3 md:flex">
            <h1 className="text-3xl font-extrabold text-gray-900">装车单</h1>
            <Button
              variant="outline"
              onClick={() => router.push("/me/sales-documents")}
              className="h-8 rounded-full px-3 text-xs font-semibold"
            >
              <ChevronLeft className="mr-1 h-3 w-3" />
              返回销售单据
            </Button>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
          <div className="p-4 md:p-5">
            {loading ? (
              <div className="flex items-center justify-center gap-3 py-16 text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                正在加载装车单...
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-12 text-center text-sm text-gray-400">
                暂无装车单。
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-gray-200">
                <div className="hidden grid-cols-[1.1fr_1fr_150px_160px_140px_120px] bg-slate-50 px-5 py-3 text-sm font-semibold text-slate-700 md:grid">
                  <div>装车单号 / 合同</div>
                  <div>需方 / 来源</div>
                  <div>装货厂家</div>
                  <div>创建时间</div>
                  <div className="text-right">总重量</div>
                  <div className="text-right">操作</div>
                </div>
                <div className="divide-y divide-gray-100">
                  {rows.map((row) => (
                    <div key={row.id} className="grid gap-4 px-5 py-4 transition-colors hover:bg-slate-50/80 md:grid-cols-[1.1fr_1fr_150px_160px_140px_120px] md:items-center">
                      <div className="min-w-0">
                        <div className="text-base font-bold text-gray-900">装车单 #{row.id}</div>
                        <div className="mt-1 text-sm text-gray-600">{row.contractNoSnapshot || "—"}</div>
                      </div>
                      <div className="text-sm text-gray-600">
                        <div>{row.buyerNameSnapshot || "—"}</div>
                        <div className="mt-1 text-xs text-gray-400">
                          {row.holdOrderId ? `留货单 #${row.holdOrderId}` : "合同直达"}
                          {row.listNameSnapshot ? ` · ${row.listNameSnapshot}` : ""}
                        </div>
                      </div>
                      <div className="text-sm text-gray-600">{row.factoryName || "—"}</div>
                      <div className="text-sm text-gray-600">{formatLoadingOrderDateTime(row.createdAt)}</div>
                      <div className="text-sm font-semibold tabular-nums text-gray-900 md:text-right">
                        {row.totalWeightTon != null ? `${row.totalWeightTon}吨` : "—"}
                      </div>
                      <div className="flex items-center md:justify-end">
                        <Button asChild variant="outline" className="h-8 rounded-full px-3 text-xs font-semibold">
                          <Link href={`/favorites/loading-orders/${row.id}`}>查看</Link>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
