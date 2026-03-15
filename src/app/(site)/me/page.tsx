// src/app/(site)/me/page.tsx
"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  User2,
  Heart,
  FileText,
  History,
  Download,
  Settings,
  LogOut,
  Sparkles,
  X,
} from "lucide-react";

interface UserInfo {
  id: number;
  phone: string;
  role: string;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface FeatureCardProps {
  icon: ReactNode;
  label: string;
  desc?: string;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
}

/* 🔹 小组件：功能卡片（企业级极简风） */
function FeatureCard({ icon, label, desc, href, onClick, disabled }: FeatureCardProps) {
  const inner = (
    <div
      className={`flex flex-col items-start justify-between w-full h-full rounded-xl border p-4 transition
      bg-white hover:shadow-sm hover:border-green-400
      ${disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
    >
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-green-50 flex items-center justify-center">
          <span className="text-green-600">{icon}</span>
        </div>
        <span className="text-sm font-semibold text-gray-800">{label}</span>
      </div>
      {desc && <p className="mt-3 text-xs leading-relaxed text-gray-500">{desc}</p>}
    </div>
  );

  if (href && !disabled) {
    return (
      <Link href={href} onClick={onClick} className="block w-full h-full">
        {inner}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      className="block w-full h-full text-left"
    >
      {inner}
    </button>
  );
}

/* 🔴 特别版小组件：红心 FeatureCard */
function FavoriteCard() {
  return (
    <Link href="/favorites" className="block w-full h-full">
      <div
        className={`flex flex-col items-start justify-between w-full h-full rounded-xl border p-4 transition
        bg-white hover:shadow-sm hover:border-red-400 cursor-pointer`}
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-red-50 flex items-center justify-center">
            <Heart size={18} className="text-red-500 fill-red-500" />
          </div>
          <span className="text-sm font-semibold text-gray-800">我的收藏</span>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-gray-500">
          查看已收藏的产品与今日价格变动。
        </p>
      </div>
    </Link>
  );
}

export default function MePage() {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showPwaDialog, setShowPwaDialog] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [platformHint, setPlatformHint] = useState<"ios" | "android" | "desktop" | "unknown">(
    "unknown"
  );

  const detectStandalone = () => {
    if (typeof window === "undefined") return false;
    const nav = window.navigator as Navigator & { standalone?: boolean };
    return (
      window.matchMedia?.("(display-mode: standalone)")?.matches === true ||
      nav.standalone === true ||
      document.referrer.startsWith("android-app://")
    );
  };

  useEffect(() => {
    let alive = true;

    async function loadUser() {
      try {
        const res = await fetch("/api/auth/me", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });
        if (res.status === 401) {
          if (!alive) return;
          window.location.href = "/login?next=" + encodeURIComponent("/me");
          return;
        }
        const data = await res.json().catch(() => ({}));

        if (!alive) return;

        // ✅ 统一用 loggedIn 判断（避免 ok 字段不一致）
        if (data?.loggedIn && data?.user) {
          setUser(data.user);
        } else {
          window.location.href = "/login?next=" + encodeURIComponent("/me");
        }
      } catch (e) {
        console.error("加载用户失败", e);
        window.location.href = "/login?next=" + encodeURIComponent("/me");
      } finally {
        if (alive) setLoading(false);
      }
    }

    loadUser();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    setIsStandalone(detectStandalone());

    const ua = window.navigator.userAgent.toLowerCase();
    const touchMac =
      window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1;
    if (/iphone|ipad|ipod/.test(ua) || touchMac) {
      setPlatformHint("ios");
    } else if (/android/.test(ua)) {
      setPlatformHint("android");
    } else if (/mac|win|linux/.test(ua)) {
      setPlatformHint("desktop");
    }

    const media = window.matchMedia?.("(display-mode: standalone)");
    const syncStandalone = () => setIsStandalone(detectStandalone());
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setInstallPrompt(null);
      syncStandalone();
    };

    media?.addEventListener?.("change", syncStandalone);
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      media?.removeEventListener?.("change", syncStandalone);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  // ✅ 退出：必须走服务端清 httpOnly cookie
  const logout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });
    } catch {
      // ignore
    } finally {
      // 让 Navbar / 其他页面立即刷新登录态
      window.dispatchEvent(new Event("gxt_logout"));
      window.location.href = "/";
    }
  };

  const maskPhone = (phone: string) => phone.replace(/^(\d{3})\d+(\d{2,4})$/, "$1****$2");

  const handleInstallPwa = async () => {
    if (isStandalone) {
      setShowPwaDialog(true);
      return;
    }

    if (!installPrompt) {
      setShowPwaDialog(true);
      return;
    }

    await installPrompt.prompt();
    const choice = await installPrompt.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") {
      setInstallPrompt(null);
    }
    setShowPwaDialog(true);
  };

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gradient-to-b from-gray-50 to-green-50">
        <div className="rounded-xl bg-white/80 px-6 py-4 shadow-sm text-gray-500 text-sm">
          正在加载个人中心…
        </div>
      </main>
    );
  }

  if (!user) return null;

  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-50 to-green-50 flex flex-col items-center py-10 px-4">
      {/* 顶部欢迎卡片 */}
      <section className="w-full max-w-4xl mb-8">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 px-6 py-6 md:px-8 md:py-7 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-green-50 flex items-center justify-center">
              <User2 className="text-green-600" size={28} />
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">个人中心</p>
              <p className="text-lg font-semibold text-gray-800">你好，{maskPhone(user.phone)}</p>
              <p className="text-xs text-gray-500 mt-1">
                角色：{user.role || "user"} · 欢迎使用钢信通 · AI 智能销售系统
              </p>
            </div>
          </div>

          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs md:text-sm
              border-green-500 text-green-600 bg-green-50/60 hover:bg-green-500 hover:text-white transition"
          >
            <Sparkles size={14} />
            开启智能报价助手
          </button>
        </div>
      </section>

      {/* 功能区块 */}
      <section className="w-full max-w-4xl space-y-6">
        {/* 我的行为 */}
        <div>
          <h2 className="text-sm font-semibold text-gray-700 mb-3">我的行为</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <FavoriteCard />

            <FeatureCard
              icon={<FileText size={18} />}
              label="报价记录"
              desc="未来展示您在平台上的报价明细。"
              disabled
              onClick={() => alert("报价记录功能开发中")}
            />

            <FeatureCard
              icon={<History size={18} />}
              label="浏览历史"
              desc="即将支持查看最近访问的产品与价格。"
              disabled
              onClick={() => alert("浏览历史功能开发中")}
            />
          </div>
        </div>

        {/* 数据与设置 */}
        <div>
          <h2 className="text-sm font-semibold text-gray-700 mb-3">数据与设置</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <FeatureCard
              icon={<FileText size={18} />}
              label="今日报价"
              desc="快速跳转到价格搜索页面。"
              href="/prices"
            />

            <FeatureCard
              icon={<Download size={18} />}
              label={isStandalone ? "应用已安装" : "安装应用"}
              desc="安装到桌面后打开更快，可像 App 一样使用，并更方便接收价格提醒。"
              onClick={() => setShowPwaDialog(true)}
            />

            <FeatureCard
              icon={<Settings size={18} />}
              label="账户设置"
              desc="后续可修改手机号、通知方式等。"
              disabled
              onClick={() => alert("账户设置功能开发中")}
            />
          </div>
        </div>

        {/* 退出登录 */}
        <div className="pt-2">
          <button
            type="button"
            onClick={logout}
            className="w-full max-w-4xl mx-auto flex items-center justify-center gap-2 rounded-xl
              border border-red-200 bg-red-50 py-3 text-sm text-red-600 hover:bg-red-100 transition"
          >
            <LogOut size={16} />
            退出登录
          </button>
        </div>
      </section>

      <footer className="mt-10 text-[11px] text-gray-400">钢信通 · AI 智能销售系统 v1.0</footer>

      {showPwaDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-lg font-semibold text-gray-900">
                  {isStandalone ? "应用已安装" : "安装钢信通应用"}
                </p>
                <p className="mt-1 text-sm text-gray-500">
                  安装后可直接从桌面打开，使用体验更接近原生 App。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPwaDialog(false)}
                className="rounded-full p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
                aria-label="关闭安装说明"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-green-100 bg-green-50/70 p-4">
              <p className="text-sm font-medium text-gray-800">安装好处</p>
              <ul className="mt-2 space-y-2 text-sm leading-6 text-gray-600">
                <li>1. 桌面一键打开，进入报价、收藏更快。</li>
                <li>2. 支持更接近 App 的全屏体验，减少浏览器干扰。</li>
                <li>3. 已安装后更方便接收价格更新提醒与后续消息通知。</li>
              </ul>
            </div>

            <div className="mt-4 rounded-xl border border-gray-100 bg-gray-50 p-4 text-sm text-gray-600">
              {isStandalone ? (
                <p>当前设备已经安装完成，可直接从桌面或应用列表打开钢信通。</p>
              ) : installPrompt ? (
                <p>当前浏览器支持直接安装，点击下方按钮后按提示确认即可。</p>
              ) : platformHint === "ios" ? (
                <div className="space-y-2">
                  <p>当前是 iPhone / iPad，请按以下步骤安装：</p>
                  <p>1. 点击 Safari 底部或顶部的“分享”按钮。</p>
                  <p>2. 在菜单中选择“添加到主屏幕”。</p>
                  <p>3. 确认名称后点击“添加”，桌面就会出现钢信通图标。</p>
                </div>
              ) : platformHint === "android" ? (
                <div className="space-y-2">
                  <p>当前是安卓手机，请按以下步骤安装：</p>
                  <p>1. 点击浏览器右上角菜单。</p>
                  <p>2. 选择“安装应用”或“添加到主屏幕”。</p>
                  <p>3. 按系统提示确认后，即可从桌面直接打开钢信通。</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <p>如果没有弹出安装框，请手动从浏览器完成安装：</p>
                  <p>1. 点击地址栏旁的安装图标，或打开浏览器菜单。</p>
                  <p>2. 选择“安装应用”或“添加到桌面”。</p>
                  <p>3. 安装后即可从桌面或应用列表直接进入钢信通。</p>
                </div>
              )}
            </div>

            <div className="mt-5 flex gap-3">
              {!isStandalone && (
                <button
                  type="button"
                  onClick={handleInstallPwa}
                  className="flex-1 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-green-700"
                >
                  {installPrompt ? "立即安装" : "查看安装方式"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowPwaDialog(false)}
                className="flex-1 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
              >
                我知道了
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
