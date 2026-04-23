// src/app/(site)/favorites/contracts/create/page.tsx
"use client";

import { ChevronLeft } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import ContractEditor from "@/components/favorites/ContractEditor";

export default function ContractCreatePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const favoriteListId = Number(searchParams.get("listId") || 0) || null;

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="space-y-3 md:hidden">
            <div>
              <h1 className="text-2xl font-extrabold text-gray-900">新建合同</h1>
              <div className="mt-1 text-sm text-gray-500">
                {favoriteListId ? "当前为收藏清单带入模式" : "当前为手工填写空白合同模式"}
              </div>
            </div>
            <Button
              variant="outline"
              onClick={() => router.push("/favorites/contracts")}
              className="h-10 w-full rounded-full px-4 text-sm font-semibold"
            >
              <ChevronLeft className="mr-1.5 h-4 w-4" />
              返回合同列表
            </Button>
          </div>
          <div className="hidden items-center justify-between gap-3 md:flex">
            <div>
              <h1 className="text-3xl font-extrabold text-gray-900">新建合同</h1>
              <div className="mt-2 text-sm text-gray-500">
                {favoriteListId ? "当前为收藏清单带入模式" : "当前为手工填写空白合同模式"}
              </div>
            </div>
            <Button
              variant="outline"
              onClick={() => router.push("/favorites/contracts")}
              className="h-8 rounded-full px-3 text-xs font-semibold"
            >
              <ChevronLeft className="mr-1 h-3 w-3" />
              返回合同列表
            </Button>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        <ContractEditor favoriteListId={favoriteListId} />
      </div>
    </main>
  );
}
