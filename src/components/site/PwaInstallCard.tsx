"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface PwaInstallCardProps {
  className?: string;
  title?: string;
  desc?: string;
  compact?: boolean;
}

function detectStandalone() {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.("(display-mode: standalone)")?.matches === true ||
    nav.standalone === true ||
    document.referrer.startsWith("android-app://")
  );
}

export default function PwaInstallCard({ className, title, desc, compact }: PwaInstallCardProps) {
  const [isStandalone, setIsStandalone] = useState(false);
  const [showPwaDialog, setShowPwaDialog] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [platformHint, setPlatformHint] = useState<"ios" | "android" | "desktop" | "unknown">(
    "unknown"
  );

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

  const handleInstallPwa = async () => {
    if (isStandalone || !installPrompt) {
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

  return (
    <>
      <button
        type="button"
        className={
          className ||
          (compact
            ? "h-full min-h-[116px] w-full rounded-xl border border-gray-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-green-300 hover:shadow-sm"
            : "w-full bg-white rounded-2xl border border-gray-100 shadow-sm p-6 text-left transition hover:border-green-400 hover:shadow-md")
        }
        onClick={() => setShowPwaDialog(true)}
      >
        <div
          className={compact ? "flex h-full flex-col" : "flex items-start justify-between gap-4"}
        >
          <div
            className={
              compact ? "flex items-start justify-between gap-3" : "flex items-start gap-4"
            }
          >
            <div
              className={
                compact
                  ? "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-50 text-green-600"
                  : "w-12 h-12 rounded-full bg-green-50 flex items-center justify-center text-green-600 shrink-0"
              }
            >
              <Download size={compact ? 18 : 22} />
            </div>
            <div className="min-w-0 flex-1">
              <p
                className={
                  compact
                    ? "truncate text-sm font-bold text-gray-900"
                    : "font-semibold text-gray-800"
                }
              >
                {title || (isStandalone ? "应用已安装" : "安装应用")}
              </p>
              <p
                className={
                  compact
                    ? "mt-4 text-xs leading-6 text-gray-500"
                    : "mt-1 text-sm text-gray-500 leading-6"
                }
              >
                {desc || "安装到桌面后打开更快，可像 App 一样使用，并更方便接收价格提醒。"}
              </p>
            </div>
            {compact ? null : (
              <span className="shrink-0 rounded-full border border-green-200 bg-green-50 px-3 py-1 text-xs font-medium text-green-600">
                {isStandalone ? "已安装" : "去安装"}
              </span>
            )}
          </div>
          {compact ? (
            <span className="mt-3 w-fit rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-[11px] font-semibold text-green-600">
              {isStandalone ? "已安装" : "去安装"}
            </span>
          ) : null}
        </div>
      </button>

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
    </>
  );
}
