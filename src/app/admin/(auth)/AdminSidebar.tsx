// src/app/admin/(auth)/AdminSidebar.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import {
  ArrowRightLeft,
  LayoutDashboard,
  Settings,
  Package,
  DollarSign,
  Upload,
  Newspaper,
  UserCog,
  Wallet,
  LogOut,
  Radar,
  Wrench, // ✅ 新增：加工项目图标
  Briefcase, // ✅ 销售总监
  UserRound, // ✅ 智能销售员工
  UsersRound,
  Building2,
} from "lucide-react";

export default function AdminSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();

  // ⭐ 未处理咨询数量
  const [pendingCount, setPendingCount] = useState(0);

  // ⭐ 获取红点数量
  useEffect(() => {
    let alive = true;

    async function load() {
      try {
        const res = await fetch("/api/admin/notification/contact-count", { cache: "no-store" });

        if (!res.ok) {
          console.error("contact-count 接口错误:", res.status);
          if (alive) setPendingCount(0);
          return;
        }

        const text = await res.text();
        if (!text) {
          if (alive) setPendingCount(0);
          return;
        }

        const data = JSON.parse(text);
        if (alive) setPendingCount(data.count ?? 0);
      } catch (err) {
        console.error("contact-count 加载失败:", err);
        if (alive) setPendingCount(0);
      }
    }

    load();
    const timer = window.setInterval(load, 60_000);
    const refresh = () => load();
    window.addEventListener("focus", refresh);
    window.addEventListener("gxt:contact-count-refresh", refresh);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("gxt:contact-count-refresh", refresh);
    };
  }, []);

  const menuItems = useMemo(
    () => [
      { href: "/admin/dashboard", label: "数据仪表盘", icon: LayoutDashboard },
      { href: "/admin/pipeline", label: "交易看板", icon: ArrowRightLeft },
      { href: "/admin/customer-billing", label: "客户账单", icon: UsersRound },
      { href: "/admin/supplier-billing", label: "供应商账单", icon: Building2 },
      { href: "/admin/settings", label: "网站设置", icon: Settings },
      { href: "/admin/products", label: "产品管理", icon: Package },
      { href: "/admin/prices", label: "价格管理", icon: DollarSign },
      { href: "/admin/news-basket", label: "新闻报价篮子", icon: Newspaper },

      // ✅ 新增：加工项目管理入口
      { href: "/admin/projects", label: "加工项目", icon: Wrench },
      { href: "/admin/ai-dashboard", label: "AI 数据大屏", icon: LayoutDashboard },
      { href: "/admin/sales-director", label: "销售总监", icon: Briefcase },
      { href: "/admin/sales-leads", label: "智能销售员工", icon: UserRound },

      { href: "/admin/customer-radar", label: "客户雷达", icon: Radar },

      { href: "/admin/contact-requests", label: "客户查价", icon: Radar, showBadge: true },

      { href: "/admin/finance", label: "AI 记账助手", icon: Wallet },
      { href: "/admin/upload-logs", label: "上传记录", icon: Upload },
      { href: "/admin/news", label: "新闻管理", icon: Newspaper },
      { href: "/admin/users", label: "管理员", icon: UserCog },
      { href: "/admin/user-permissions", label: "前台权限", icon: UserCog },
    ],
    []
  );

  const safePath = pathname ?? "";

  const isActiveHref = (href: string) => {
    if (href === "/admin/pipeline") {
      return safePath === "/admin" || safePath === "/admin/pipeline";
    }
    return safePath === href || safePath.startsWith(href + "/");
  };

  const handleLogout = () => {
    localStorage.removeItem("admin_token");
    onNavigate?.();
    router.push("/admin/login");
  };

  return (
    <aside className="flex h-full w-full flex-col overflow-hidden border-r border-gray-100 bg-white px-4 py-6 md:w-[260px]">
      {/* 顶部品牌区 */}
      <div className="mb-5 shrink-0">
        <div className="flex items-center gap-3">
          {/* Logo块（苹果式：柔和底 + 轻边框） */}
          <div className="w-10 h-10 rounded-2xl bg-yellow-50 border border-yellow-100 flex items-center justify-center">
            <span className="text-sm font-extrabold text-gray-900">SXT</span>
          </div>

          <div className="min-w-0">
            <div className="text-sm font-extrabold text-gray-900 leading-tight truncate">
              钢信通后台
            </div>
            <div className="text-xs text-gray-500 leading-tight truncate">Admin Console</div>
          </div>
        </div>
      </div>

      {/* 导航区（卡片容器） */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 [touch-action:pan-y] [-webkit-overflow-scrolling:touch]">
        <nav className="rounded-2xl border border-gray-100 bg-gray-50/40 p-2 space-y-1">
          {menuItems.map(({ href, label, icon: Icon, showBadge }) => {
            const active = isActiveHref(href);

            return (
              <Link
                key={href}
                href={href}
                onClick={() => onNavigate?.()}
                className={[
                  "group relative flex items-center gap-3 px-3 py-2.5 rounded-2xl transition-all select-none",
                  "focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-300",
                  active
                    ? "bg-gray-900 text-white shadow-sm"
                    : "text-gray-700 hover:bg-white hover:shadow-sm",
                ].join(" ")}
              >
                {/* Icon：苹果式轻容器（active反色） */}
                <span
                  className={[
                    "w-9 h-9 rounded-2xl flex items-center justify-center border transition-all",
                    active
                      ? "bg-white/10 border-white/15"
                      : "bg-white border-gray-200 group-hover:border-gray-300",
                  ].join(" ")}
                >
                  <Icon size={18} className={active ? "text-white" : "text-gray-700"} />
                </span>

                <span className="text-sm font-bold truncate">{label}</span>

                {/* 右侧状态区：红点/计数 */}
                {showBadge && pendingCount > 0 && (
                  <span className="ml-auto inline-flex items-center gap-2">
                    {/* count pill（更高级，替代纯红点） */}
                    <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-red-500 text-white shadow-sm">
                      {pendingCount > 99 ? "99+" : pendingCount}
                    </span>
                  </span>
                )}

                {/* 轻微高亮边（active） */}
                {active && (
                  <span className="absolute left-1 top-1/2 -translate-y-1/2 w-1.5 h-6 rounded-full bg-yellow-400" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* 轻提示（Meta） */}
        <div className="mt-4 px-1">
          <div className="text-xs text-gray-500 leading-relaxed">
            提示：客户查价有新消息时会出现红色计数。
          </div>
        </div>
      </div>

      {/* 底部操作区 */}
      <div className="mt-4 shrink-0 border-t border-gray-100 bg-white pt-5">
        <button
          onClick={handleLogout}
          className={[
            "w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl transition-all",
            "border border-gray-200 bg-white hover:bg-gray-50 hover:shadow-sm",
            "focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-300",
          ].join(" ")}
        >
          <span className="w-9 h-9 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center">
            <LogOut size={18} className="text-red-600" />
          </span>
          <span className="text-sm font-extrabold text-gray-900">退出登录</span>
          <span className="ml-auto text-xs text-gray-400 font-semibold">Logout</span>
        </button>

        <div className="mt-3 text-[10px] text-gray-400 tracking-widest uppercase text-center">
          Steel Xintong · Admin
        </div>
      </div>
    </aside>
  );
}
