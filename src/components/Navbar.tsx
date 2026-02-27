// src/components/Navbar.tsx
"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useEffect, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X, Heart } from "lucide-react";
import { connectWebSocket } from "@/lib/socket";
import { useSiteSettings } from "@/hooks/useSiteSettings";

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [visible, setVisible] = useState(true);
  const [hasNewPrice, setHasNewPrice] = useState(false);
  const [isLogin, setIsLogin] = useState<boolean | null>(null); // null = 加载中

  const pathname = usePathname();
  const router = useRouter();
  const { settings } = useSiteSettings();

  const companyName =
    settings?.company_name || settings?.site_name || "天津市钢信通商贸有限公司";
  const companyNameEn =
    settings?.company_name_en ||
    settings?.site_name_en ||
    "Tianjin Steel Xintong Trading Co., Ltd.";
  const logoSrc = settings?.logo_url || "/images/logo.webp";

  /* ============================================================
     1. 页面滚动：向下隐藏导航栏、向上显示
  ============================================================ */
  useEffect(() => {
    let lastScrollY = window.scrollY;

    const handleScroll = () => {
      const currentY = window.scrollY;
      if (currentY > lastScrollY && currentY > 100) setVisible(false);
      else setVisible(true);

      setScrolled(currentY > 20);
      lastScrollY = currentY;
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  /* ============================================================
     2. WebSocket 推送：价格更新提醒
  ============================================================ */
  useEffect(() => {
    const ws = connectWebSocket((msg) => {
      const payload = msg && typeof msg === "object" ? (msg as Record<string, unknown>) : null;
      if (payload?.type === "price_update") {
        const data = payload?.data as
          | { product_name?: string; new_price?: number }
          | undefined;
        setHasNewPrice(true);
        showNotification(String(data?.product_name || ""), Number(data?.new_price || 0));
      }
    });

    if (typeof Notification !== "undefined" && Notification.permission !== "granted") {
      Notification.requestPermission();
    }

    return () => ws && ws.close();
  }, []);

  const showNotification = (name: string, price: number) => {
    if (typeof Notification === "undefined") return;
    if (Notification.permission === "granted") {
      new Notification("钢信通价格提醒", {
        body: `${name} 最新报价：${price} 元/吨`,
        icon: "/icons/pwa-192.png",
      });
    }
  };

  /* ============================================================
     3. 登录状态检查：调用 /api/auth/me
     ✅ 核心增强：
       - 支持 0/300/1200ms 三次重试（解决 cookie 刚落地的延迟）
       - 路由变化也会检查（push 到新页面时不会卡住旧状态）
       - window focus / visibility / 自定义事件 都会检查
  ============================================================ */
  const checkLogin = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", {
        credentials: "include",
        cache: "no-store",
      });

      if (res.status === 401) {
        setIsLogin(false);
        return;
      }

      const data = (await res.json().catch(() => ({}))) as unknown;
      const record =
        typeof data === "object" && data !== null ? (data as Record<string, unknown>) : null;
      setIsLogin(!!record?.loggedIn);
    } catch {
      setIsLogin(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;

    const safeCheck = async () => {
      if (!alive) return;
      await checkLogin();
    };

    // 第一次立即检查
    safeCheck();

    // ✅ 三次重试（解决“刚登录”瞬间 cookie 未生效）
    const t1 = window.setTimeout(safeCheck, 300);
    const t2 = window.setTimeout(safeCheck, 1200);

    // ✅ 自定义事件：登录页/其它地方可 dispatch 触发刷新
    const onLogin = () => safeCheck();

    window.addEventListener("gxt_login", onLogin);

    // ✅ 标签页切换同步
    const onVis = () => {
      if (document.visibilityState === "visible") safeCheck();
    };
    document.addEventListener("visibilitychange", onVis);

    // ✅ 窗口重新聚焦同步
    const onFocus = () => safeCheck();
    window.addEventListener("focus", onFocus);

    return () => {
      alive = false;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("gxt_login", onLogin);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onFocus);
    };
  }, [checkLogin]);

  // ✅ 路由变化时也检查一次（避免 push 后状态不刷新）
  useEffect(() => {
    checkLogin();
  }, [pathname, checkLogin]);

  /* ============================================================
     5. 顶部导航菜单
  ============================================================ */
  const links = [
    { href: "/", label: "首页" },
    { href: "/products", label: "产品中心" },
    { href: "/projects", label: "项目与加工" }, // ✅ 新增：项目页入口
    { href: "/prices", label: "价格查询" },
    { href: "/news", label: "行业新闻" },
    { href: "/favorites", label: "我的收藏" },
    { href: "/contact", label: "联系我们" },
  ];

  // ✅ 支持 /xxx 与 /xxx/* 都算激活（例如 /projects/xxx）
  const isActive = (href: string) => {
    if (!pathname) return false;
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(href + "/");
  };

  return (
    <nav
      className={`fixed top-0 left-0 w-full z-50 transition-all duration-500 ${
        visible ? "translate-y-0" : "-translate-y-full"
      } ${scrolled ? "bg-white/95 shadow-md backdrop-blur" : "bg-white"}`}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between px-4 py-2 md:py-3">
        {/* LOGO */}
        <Link href="/" className="flex items-center space-x-2">
          <Image
            src={logoSrc}
            alt="钢信通 Logo"
            width={40}
            height={40}
            className="object-contain"
          />
          <div className="flex flex-col leading-tight">
            <span className="font-bold text-lg text-gray-900">{companyName}</span>
            <span className="text-xs text-gray-500">{companyNameEn}</span>
          </div>
        </Link>

        {/* 桌面导航 */}
        <div className="hidden md:flex items-center space-x-8 text-[15px] font-medium">
          {links.map((link) => {
            if (link.href === "/favorites") {
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`relative flex items-center transition ${
                    isActive(link.href)
                      ? "text-yellow-500 font-semibold"
                      : "text-gray-700 hover:text-yellow-500"
                  }`}
                >
                  <span>{link.label}</span>
                  <Heart
                    size={18}
                    className={`ml-1 transition ${
                      isActive("/favorites") ? "text-red-500" : "text-gray-600 hover:text-red-500"
                    }`}
                  />
                  {hasNewPrice && (
                    <span className="absolute -top-1 -right-2 w-2.5 h-2.5 bg-red-500 rounded-full animate-pulse" />
                  )}
                </Link>
              );
            }

            return (
              <Link
                key={link.href}
                href={link.href}
                className={`transition ${
                  isActive(link.href)
                    ? "text-yellow-500 font-semibold"
                    : "text-gray-700 hover:text-yellow-500"
                }`}
              >
                {link.label}
              </Link>
            );
          })}

          {/* 登录状态按钮区 */}
          {isLogin === null ? (
            <div className="h-[36px] px-6 flex items-center justify-center text-gray-400 text-sm">
              加载中...
            </div>
          ) : isLogin ? (
            <div className="flex items-center gap-2">
              <Link
                href="/me"
                className="flex items-center gap-2 h-[36px] border border-green-500 text-green-700 px-4 rounded-md font-medium hover:bg-green-500 hover:text-white transition"
              >
                <div className="w-5 h-5 rounded-full bg-green-500/20 flex items-center justify-center">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth="2"
                    stroke="currentColor"
                    className="w-4 h-4"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 12c2.21 0 4-1.79 4-4S14.21 4 12 4 8 5.79 8 8s1.79 4 4 4Zm0 2c-3.314 0-6 2.686-6 6h2c0-2.21 1.79-4 4-4s4 1.79 4 4h2c0-3.314-2.686-6-6-6Z"
                    />
                  </svg>
                </div>
                我的中心
              </Link>
            </div>
          ) : (
            <Link
              href="/login"
              className="flex items-center justify-center h-[36px] border border-yellow-400 text-yellow-600 px-4 rounded-md font-medium hover:bg-yellow-400 hover:text-black transition"
            >
              登录
            </Link>
          )}
        </div>

        {/* 手机端 Menu按钮 */}
        <button
          className="md:hidden p-2 rounded text-gray-700 hover:text-yellow-500"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* 手机端展开菜单 */}
      {menuOpen && (
        <div className="md:hidden bg-white border-t border-gray-100 shadow-md">
          <div className="flex flex-col space-y-4 py-4 px-6">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className={`transition ${
                  isActive(link.href)
                    ? "text-yellow-500 font-semibold"
                    : "text-gray-700 hover:text-yellow-500"
                }`}
              >
                {link.label}
              </Link>
            ))}

            {isLogin ? (
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    router.push("/me");
                  }}
                  className="w-full py-2 rounded-md font-medium transition bg-green-500 text-white hover:bg-green-600"
                >
                  我的中心
                </button>
              </div>
            ) : (
              <button
                onClick={() => router.push("/login")}
                className="mt-2 w-full py-2 rounded-md font-medium transition bg-yellow-400 text-black hover:bg-yellow-300"
              >
                登录
              </button>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
