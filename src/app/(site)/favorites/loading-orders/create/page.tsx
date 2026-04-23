// src/app/(site)/favorites/loading-orders/create/page.tsx
"use client";

import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-hot-toast";
import DocumentFlowSection from "@/components/pipeline/DocumentFlowSection";

export default function CreateLoadingOrderPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const hasStartedRef = useRef(false);
  const contractId = Number(searchParams.get("contractId") || 0);
  const inventoryIds = Array.from(
    new Set(
      String(searchParams.get("inventoryIds") || "")
        .split(",")
        .map((item) => Number(item))
        .filter((item) => Number.isInteger(item) && item > 0)
    )
  );

  useEffect(() => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;

    const run = async () => {
      try {
        let res: Response;
        if (inventoryIds.length > 0) {
          res = await fetch("/api/loading-orders/from-inventory", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ inventoryIds }),
          });
        } else {
          if (!Number.isInteger(contractId) || contractId <= 0) {
            toast.error("装车来源参数无效");
            router.replace("/favorites/inventory");
            return;
          }

          res = await fetch(`/api/loading-orders/from-contract/${contractId}`, {
            method: "POST",
          });
        }

        const json = await res.json().catch(() => ({}));
        if (!res.ok || json?.ok === false || !json?.order?.id) {
          throw new Error(json?.msg || "创建装车单失败");
        }
        toast.success("装车单已生成");
        router.replace(`/favorites/loading-orders/${json.order.id}`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "创建装车单失败");
        if (inventoryIds.length > 0) {
          router.replace("/favorites/inventory");
          return;
        }
        router.replace(`/favorites/contracts/${contractId}`);
      }
    };

    void run();
  }, [contractId, inventoryIds, router]);

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="gxt-container px-4 py-10 md:px-8">
        <div className="mx-auto max-w-5xl space-y-5">
          {inventoryIds.length === 0 && contractId > 0 ? (
            <DocumentFlowSection docType="contract" docId={contractId} previewTarget="loading" />
          ) : null}
          <div className="flex min-h-[36vh] items-center justify-center rounded-3xl border border-gray-200 bg-white px-6 py-5 text-sm text-gray-500 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            {inventoryIds.length > 0 ? "正在根据库存生成装车单..." : "正在根据合同生成装车单..."}
          </div>
        </div>
      </div>
    </main>
  );
}
