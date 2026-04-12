// src/app/admin/(auth)/layout.tsx
"use client";

import { ReactNode, useEffect, useState } from "react";
import AdminSidebar from "./AdminSidebar";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, Menu, X } from "lucide-react";

export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  // ✅ 手机侧边栏开关
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopSidebarVisible, setDesktopSidebarVisible] = useState(true);

  // ✅ 移除自动重定向，避免水合错误

  // ✅ 路由变化时：自动关闭手机侧边栏
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!sidebarOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [sidebarOpen]);

  return (
    <div className="h-[100dvh] overflow-hidden bg-gray-50 text-gray-900">
      {/* ===================== 手机顶部栏 ===================== */}
      <header className="md:hidden sticky top-0 z-40 bg-white border-b">
        <div className="h-12 px-3 flex items-center justify-between">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-md hover:bg-gray-100 active:bg-gray-200"
            aria-label="打开菜单"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="text-sm font-semibold text-gray-800">钢信通后台</div>

          {/* 右侧占位，保持居中 */}
          <div className="w-9" />
        </div>
      </header>

      {/* ===================== 主体布局 ===================== */}
      <div className="flex h-[calc(100dvh-48px)] min-h-0 md:h-[100dvh]">
        {/* ✅ 桌面侧边栏（固定显示） */}
        <div
          className={[
            "hidden h-full shrink-0 overflow-hidden transition-[width,opacity] duration-200 md:block",
            desktopSidebarVisible ? "md:w-[260px] md:opacity-100" : "md:w-0 md:opacity-0",
          ].join(" ")}
        >
          <AdminSidebar />
        </div>

        {/* ✅ 手机侧边栏：遮罩 + 抽屉 */}
        {sidebarOpen && (
          <div className="md:hidden fixed inset-0 z-50">
            {/* 遮罩 */}
            <div className="absolute inset-0 bg-black/40" onClick={() => setSidebarOpen(false)} />

            {/* 抽屉 */}
            <div className="absolute inset-y-0 left-0 w-[78%] max-w-[320px] bg-white shadow-xl flex flex-col overflow-hidden">
              <div className="h-12 px-3 flex items-center justify-between border-b">
                <div className="text-sm font-semibold text-gray-800">钢信通后台</div>
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="p-2 rounded-md hover:bg-gray-100 active:bg-gray-200"
                  aria-label="关闭菜单"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain [touch-action:pan-y] [-webkit-overflow-scrolling:touch]">
                <AdminSidebar onNavigate={() => setSidebarOpen(false)} />
              </div>
            </div>
          </div>
        )}

        {/* ✅ 主内容区域 */}
        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 md:p-8">
          <div className="mb-4 hidden md:flex">
            <button
              type="button"
              onClick={() => setDesktopSidebarVisible((visible) => !visible)}
              className="inline-flex items-center gap-2 rounded-2xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm transition hover:bg-gray-50"
              aria-label={desktopSidebarVisible ? "隐藏边栏" : "显示边栏"}
              aria-pressed={desktopSidebarVisible}
            >
              {desktopSidebarVisible ? (
                <ChevronLeft className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
              {desktopSidebarVisible ? "隐藏边栏" : "显示边栏"}
            </button>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
