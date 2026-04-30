// src/components/Navbar.tsx
"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useEffect, useCallback, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { X, Heart } from "lucide-react";
import { connectWebSocket } from "@/lib/socket";
import { fetchFavoriteList, type FavoriteListItem } from "@/lib/api";
import { useSiteSettings } from "@/hooks/useSiteSettings";

type FavoritePriceSnapshot = Record<
  string,
  {
    taxPrice: number | null;
    netPrice: number | null;
    updateTime: string | null;
  }
>;

const PWA_FAVORITE_ALERT_INTERVAL_MS = 60 * 1000;
const PWA_NOTIFY_PROMPT_KEY = "gxt:pwa-notify-prompted:v1";
const FAVORITE_UNREAD_PRICE_KEY = "gxt:favorite-price-unread:v1";

function isStandalonePwa() {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.("(display-mode: standalone)")?.matches === true ||
    nav.standalone === true ||
    document.referrer.startsWith("android-app://")
  );
}

function toPriceNumber(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function buildFavoriteSnapshot(items: FavoriteListItem[]) {
  const out: FavoritePriceSnapshot = {};
  for (const item of items) {
    const key = String(item.key || "").trim();
    if (!key) continue;
    out[key] = {
      taxPrice: toPriceNumber(item.taxPrice),
      netPrice: toPriceNumber(item.netPrice),
      updateTime: item.updateTime ? String(item.updateTime) : null,
    };
  }
  return out;
}

function readFavoriteSnapshot(storageKey: string) {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FavoritePriceSnapshot;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeFavoriteSnapshot(storageKey: string, snapshot: FavoritePriceSnapshot) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(snapshot));
  } catch {
    // ignore
  }
}

function hasFavoritePriceChanged(
  prev: FavoritePriceSnapshot[string] | undefined,
  item: FavoriteListItem
) {
  if (!prev) return false;
  const taxPrice = toPriceNumber(item.taxPrice);
  const netPrice = toPriceNumber(item.netPrice);
  const updateTime = item.updateTime ? String(item.updateTime) : null;
  return prev.taxPrice !== taxPrice || prev.netPrice !== netPrice || prev.updateTime !== updateTime;
}

function buildFavoriteUnreadKey(userId: string) {
  return `${FAVORITE_UNREAD_PRICE_KEY}:${userId}`;
}

function readFavoriteUnread(userId: string) {
  if (typeof window === "undefined" || !userId) return false;
  try {
    return window.localStorage.getItem(buildFavoriteUnreadKey(userId)) === "1";
  } catch {
    return false;
  }
}

function writeFavoriteUnread(userId: string, unread: boolean) {
  if (typeof window === "undefined" || !userId) return;
  try {
    const key = buildFavoriteUnreadKey(userId);
    if (unread) window.localStorage.setItem(key, "1");
    else window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [visible, setVisible] = useState(true);
  const [hasUnreadFavoritePrice, setHasUnreadFavoritePrice] = useState(false);
  const [isLogin, setIsLogin] = useState<boolean | null>(null); // null = 加载中
  const [authUserId, setAuthUserId] = useState<string>("");
  const [isStandalone, setIsStandalone] = useState(false);
  const visibleRef = useRef(true);
  const scrolledRef = useRef(false);

  const pathname = usePathname();
  const router = useRouter();
  const { settings } = useSiteSettings();

  const companyName = settings?.company_name || settings?.site_name || "天津市钢信通商贸有限公司";
  const companyNameEn =
    settings?.company_name_en ||
    settings?.site_name_en ||
    "Tianjin Steel Xintong Trading Co., Ltd.";
  const logoSrc = settings?.logo_url || "/images/logo.webp";
  const [resolvedLogoSrc, setResolvedLogoSrc] = useState(logoSrc);

  useEffect(() => {
    setResolvedLogoSrc(logoSrc);
  }, [logoSrc]);

  /* ============================================================
     1. 页面滚动：向下隐藏导航栏、向上显示
  ============================================================ */
  useEffect(() => {
    let lastScrollY = window.scrollY;
    let ticking = false;

    const handleScroll = () => {
      if (ticking) return;
      ticking = true;

      window.requestAnimationFrame(() => {
        const currentY = window.scrollY;
        const scrollDelta = currentY - lastScrollY;
        const isScrollingDown = scrollDelta > 8;
        const isScrollingUp = scrollDelta < -8;
        const nextVisible =
          currentY <= 20
            ? true
            : isScrollingDown && currentY > 100
              ? false
              : isScrollingUp
                ? true
                : visibleRef.current;
        const nextScrolled = currentY > 20;

        if (visibleRef.current !== nextVisible) {
          visibleRef.current = nextVisible;
          setVisible(nextVisible);
        }

        if (scrolledRef.current !== nextScrolled) {
          scrolledRef.current = nextScrolled;
          setScrolled(nextScrolled);
        }

        lastScrollY = currentY;
        ticking = false;
      });
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  /* ============================================================
     2. WebSocket 推送：价格更新提醒
  ============================================================ */
  useEffect(() => {
    setIsStandalone(isStandalonePwa());
    const media = window.matchMedia?.("(display-mode: standalone)");
    const syncStandalone = () => setIsStandalone(isStandalonePwa());
    media?.addEventListener?.("change", syncStandalone);
    window.addEventListener("appinstalled", syncStandalone);
    return () => {
      media?.removeEventListener?.("change", syncStandalone);
      window.removeEventListener("appinstalled", syncStandalone);
    };
  }, []);

  const showNotification = useCallback(
    (name: string, price: number) => {
      if (typeof Notification === "undefined") return;
      if (Notification.permission === "granted") {
        const notification = new Notification("钢信通价格提醒", {
          body: `${name} 最新报价：${price} 元/吨`,
          icon: "/icons/icon-192.png",
        });
        notification.onclick = () => {
          window.focus();
          router.push("/prices");
          notification.close();
        };
      }
    },
    [router]
  );

  useEffect(() => {
    const ws = connectWebSocket((msg) => {
      const payload = msg && typeof msg === "object" ? (msg as Record<string, unknown>) : null;
      if (payload?.type === "price_update") {
        const data = payload?.data as { product_name?: string; new_price?: number } | undefined;
        showNotification(String(data?.product_name || ""), Number(data?.new_price || 0));
      }
    });

    if (
      typeof Notification !== "undefined" &&
      isStandalone &&
      Notification.permission === "default" &&
      !window.localStorage.getItem(PWA_NOTIFY_PROMPT_KEY)
    ) {
      window.localStorage.setItem(PWA_NOTIFY_PROMPT_KEY, "1");
      Notification.requestPermission();
    }

    return () => ws && ws.close();
  }, [isStandalone, showNotification]);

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
      const userRecord =
        record?.user && typeof record.user === "object"
          ? (record.user as Record<string, unknown>)
          : null;
      const rawUserId = userRecord?.id;
      const nextUserId =
        rawUserId === null || rawUserId === undefined ? "" : String(rawUserId).trim();
      setAuthUserId(nextUserId);
      setIsLogin(!!record?.loggedIn);
    } catch {
      setAuthUserId("");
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

  useEffect(() => {
    if (isLogin !== true || !authUserId) {
      setHasUnreadFavoritePrice(false);
      return;
    }
    setHasUnreadFavoritePrice(readFavoriteUnread(authUserId));
  }, [authUserId, isLogin]);

  const markFavoriteUpdatesRead = useCallback(() => {
    if (!authUserId) return;
    writeFavoriteUnread(authUserId, false);
    setHasUnreadFavoritePrice(false);
  }, [authUserId]);

  useEffect(() => {
    if (!pathname) return;
    if (pathname === "/favorites" || pathname.startsWith("/favorites/")) {
      markFavoriteUpdatesRead();
    }
  }, [markFavoriteUpdatesRead, pathname]);

  useEffect(() => {
    if (isLogin !== true || !authUserId) return;

    const storageKey = `gxt:pwa-favorite-price-snapshot:v1:${authUserId}`;
    let alive = true;
    let running = false;

    const notifyFavoritePriceChange = (item: FavoriteListItem) => {
      const productName = String(item.productName || "").trim() || "收藏商品";
      const specification = String(item.specification || "").trim();
      const taxPrice = toPriceNumber(item.taxPrice);
      const body = [
        specification ? `${specification}` : "",
        taxPrice != null ? `最新含税价：${Math.round(taxPrice)} 元/吨` : "价格已更新",
      ]
        .filter(Boolean)
        .join(" ");

      const notification = new Notification("收藏价格更新", {
        body: `${productName} ${body}`.trim(),
        icon: "/icons/icon-192.png",
        tag: `favorite-price:${item.key}`,
      });

      notification.onclick = () => {
        window.focus();
        router.push("/favorites");
        notification.close();
      };
    };

    const syncFavorites = async () => {
      if (!alive || running) return;
      running = true;
      try {
        const res = await fetchFavoriteList();
        if (!alive || !res.ok || res.needLogin) return;

        const items = Array.isArray(res.data) ? res.data : [];
        const prevSnapshot = readFavoriteSnapshot(storageKey);
        const nextSnapshot = buildFavoriteSnapshot(items);

        if (prevSnapshot) {
          const changed = items.filter((item) =>
            hasFavoritePriceChanged(prevSnapshot[String(item.key || "").trim()], item)
          );

          if (changed.length > 0) {
            setHasUnreadFavoritePrice(true);
            writeFavoriteUnread(authUserId, true);
          }

          if (
            isStandalone &&
            typeof Notification !== "undefined" &&
            Notification.permission === "granted"
          ) {
            changed.slice(0, 3).forEach((item) => notifyFavoritePriceChange(item));

            if (changed.length > 3) {
              const summary = new Notification("收藏价格更新", {
                body: `有 ${changed.length} 个收藏商品价格发生变化，点击查看详情`,
                icon: "/icons/icon-192.png",
                tag: "favorite-price:summary",
              });
              summary.onclick = () => {
                window.focus();
                router.push("/favorites");
                summary.close();
              };
            }
          }
        }

        writeFavoriteSnapshot(storageKey, nextSnapshot);
      } catch {
        // ignore poll errors
      } finally {
        running = false;
      }
    };

    void syncFavorites();
    const timer = window.setInterval(() => {
      void syncFavorites();
    }, PWA_FAVORITE_ALERT_INTERVAL_MS);
    const onFocus = () => void syncFavorites();
    const onVisible = () => {
      if (document.visibilityState === "visible") void syncFavorites();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [authUserId, isLogin, isStandalone, router]);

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
      className={`fixed top-0 left-0 w-full z-50 transform-gpu transition-transform duration-300 ease-in-out ${
        visible ? "translate-y-0" : "-translate-y-[calc(100%+1px)]"
      } ${scrolled ? "bg-white/95 shadow-md backdrop-blur" : "bg-white"}`}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between px-4 py-2 md:py-3">
        {/* LOGO */}
        <Link href="/" className="flex items-center space-x-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center [backface-visibility:hidden] [transform:translateZ(0)]">
            <Image
              src={resolvedLogoSrc}
              alt="钢信通 Logo"
              width={40}
              height={40}
              priority
              loading="eager"
              sizes="40px"
              className="h-10 w-10 object-contain"
              draggable={false}
              onError={() => {
                if (resolvedLogoSrc !== "/images/logo.webp") {
                  setResolvedLogoSrc("/images/logo.webp");
                }
              }}
            />
          </span>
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
                  onClick={markFavoriteUpdatesRead}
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
                      hasUnreadFavoritePrice ? "favorite-heart-breath text-red-500" : ""
                    } ${
                      isActive("/favorites") ? "text-red-500" : "text-gray-600 hover:text-red-500"
                    }`}
                  />
                  {hasUnreadFavoritePrice && (
                    <span className="absolute -top-1 -right-2 h-2.5 w-2.5 rounded-full bg-red-500 favorite-heart-dot" />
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
          className="md:hidden rounded p-2 text-gray-700 hover:text-yellow-500"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? "关闭菜单" : "打开菜单"}
        >
          {menuOpen ? (
            <X size={24} />
          ) : (
            <span className="flex h-6 w-6 flex-col items-center justify-center gap-1">
              <span
                className={`block h-0.5 w-5 rounded-full bg-current transition-all ${
                  hasUnreadFavoritePrice ? "favorite-menu-line-breath" : ""
                }`}
              />
              <span className="block h-0.5 w-5 rounded-full bg-current transition-all" />
              <span className="block h-0.5 w-5 rounded-full bg-current transition-all" />
            </span>
          )}
        </button>
      </div>

      {/* 手机端展开菜单 */}
      {menuOpen && (
        <div className="md:hidden bg-white border-t border-gray-100 shadow-md">
          <div className="flex flex-col space-y-4 py-4 px-6">
            {links.map((link) => {
              if (link.href === "/favorites") {
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => {
                      markFavoriteUpdatesRead();
                      setMenuOpen(false);
                    }}
                    className={`flex items-center justify-between transition ${
                      isActive(link.href)
                        ? "text-yellow-500 font-semibold"
                        : "text-gray-700 hover:text-yellow-500"
                    }`}
                  >
                    <span>{link.label}</span>
                    <Heart
                      size={18}
                      className={hasUnreadFavoritePrice ? "favorite-heart-breath text-red-500" : ""}
                    />
                  </Link>
                );
              }

              return (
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
              );
            })}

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
