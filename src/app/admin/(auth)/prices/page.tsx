"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { UploadCloud, Settings, Building2, LayoutGrid } from "lucide-react";
import BasePriceManager from "@/components/admin/BasePriceManager";
import PriceRuleManager from "@/components/admin/price-rules/PriceRuleManager";
import PipeMatrixCard from "@/components/admin/PipeMatrixCard";
import SteelProfileMatrixCard from "@/components/admin/SteelProfileMatrixCard";
// ⭐ 引入新组件
import PriceUploadSection from "@/components/admin/PriceUploadSection";

type PriceTab = "upload" | "logic" | "pipe" | "steel";

function UploadPricePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchTab = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState<PriceTab>(() => {
    if (
      searchTab === "upload" ||
      searchTab === "logic" ||
      searchTab === "pipe" ||
      searchTab === "steel"
    ) {
      return searchTab;
    }
    return "upload";
  });

  // 矩阵生成成功提示 (保留 BasePriceManager 的回调逻辑)
  const [matrixMsg, setMatrixMsg] = useState<string | null>(null);
  const [matrixCount, setMatrixCount] = useState<number | null>(null);

  function handleMatrixGenerated(count: number) {
    setMatrixMsg("🎉 带钢规格矩阵已自动生成！");
    setMatrixCount(count);
    setTimeout(() => {
      setMatrixMsg(null);
      setMatrixCount(null);
    }, 3000);
  }

  // 定义 Tab 配置
  const tabs = [
    { id: "upload", label: "价格表上传", icon: UploadCloud },
    { id: "logic", label: "基础价/规则", icon: Settings },
    { id: "pipe", label: "管类矩阵", icon: LayoutGrid },
    { id: "steel", label: "型钢矩阵", icon: Building2 },
  ] as const;

  useEffect(() => {
    if (
      searchTab === "upload" ||
      searchTab === "logic" ||
      searchTab === "pipe" ||
      searchTab === "steel"
    ) {
      setActiveTab(searchTab);
      return;
    }
    setActiveTab("upload");
  }, [searchTab]);

  useEffect(() => {
    const currentTab = searchParams.get("tab");
    if (currentTab === activeTab) return;
    router.replace(`/admin/prices?tab=${activeTab}`);
  }, [activeTab, router, searchParams]);

  return (
    <main className="min-h-screen bg-gray-50 flex flex-col items-center py-4 px-4">
      {/* ======= 1. 顶部导航栏 ======= */}
      <div className="w-full max-w-7xl bg-white border rounded-xl shadow-sm px-4 py-3 mb-4 flex flex-col md:flex-row items-center justify-between gap-4">
        {/* 左侧标题 */}
        <div className="flex items-center gap-2">
          <div className="p-2 bg-blue-50 rounded-lg">
            <UploadCloud className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-gray-800">价格管理中心</h1>
            <p className="text-[10px] text-gray-500 hidden sm:block">
              维护基础价、加价规则及各类矩阵
            </p>
          </div>
        </div>

        {/* 右侧 Tabs */}
        <div className="flex p-1 bg-gray-100 rounded-lg overflow-x-auto max-w-full no-scrollbar">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`
                  flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap
                  ${
                    isActive
                      ? "bg-white text-blue-600 shadow-sm ring-1 ring-black/5"
                      : "text-gray-600 hover:text-gray-900 hover:bg-gray-200/50"
                  }
                `}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ======= 2. 全局提示信息 ======= */}
      {matrixMsg && (
        <div className="mb-4 w-full max-w-5xl bg-emerald-50 text-emerald-700 border border-emerald-200 px-4 py-2 rounded-lg shadow-sm flex items-center justify-center text-sm animate-fade-in">
          <strong>{matrixMsg}</strong>
          {matrixCount !== null && (
            <span className="ml-1 text-emerald-600">（共 {matrixCount} 条）</span>
          )}
        </div>
      )}

      {/* ======= 3. 内容区域 ======= */}
      <div className="w-full flex-1 flex justify-center">
        {/* Tab 1: 价格表上传 (引用新组件) */}
        {activeTab === "upload" && <PriceUploadSection />}

        {/* Tab 2: 基础价逻辑 */}
        {activeTab === "logic" && (
          <div className="w-full max-w-[1400px] grid grid-cols-1 lg:grid-cols-2 gap-4 h-full">
            <BasePriceManager onMatrixGenerated={handleMatrixGenerated} />
            <PriceRuleManager />
          </div>
        )}

        {/* Tab 3: 管类矩阵 */}
        {activeTab === "pipe" && (
          <div className="w-full max-w-6xl">
            <PipeMatrixCard />
          </div>
        )}

        {/* Tab 4: 型钢矩阵 */}
        {activeTab === "steel" && (
          <div className="w-full max-w-6xl">
            <SteelProfileMatrixCard />
          </div>
        )}
      </div>
    </main>
  );
}

function UploadPricePageFallback() {
  return (
    <main className="min-h-screen bg-gray-50 px-4 py-4">
      <div className="mx-auto flex min-h-[40vh] w-full max-w-7xl items-center justify-center rounded-xl border bg-white text-sm text-gray-500 shadow-sm">
        正在加载价格管理中心...
      </div>
    </main>
  );
}

export default function UploadPricePage() {
  return (
    <Suspense fallback={<UploadPricePageFallback />}>
      <UploadPricePageContent />
    </Suspense>
  );
}
