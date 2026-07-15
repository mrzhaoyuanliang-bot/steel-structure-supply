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
                {title || (isStandalone ? "App Installed" : "Install App")}
              </p>
              <p
                className={
                  compact
                    ? "mt-4 text-xs leading-6 text-gray-500"
                    : "mt-1 text-sm text-gray-500 leading-6"
                }
              >
                {desc || "Install to your home screen for faster access and price alerts."}
              </p>
            </div>
            {compact ? null : (
              <span className="shrink-0 rounded-full border border-green-200 bg-green-50 px-3 py-1 text-xs font-medium text-green-600">
                {isStandalone ? "Installed" : "Install"}
              </span>
            )}
          </div>
          {compact ? (
            <span className="mt-3 w-fit rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-[11px] font-semibold text-green-600">
              {isStandalone ? "Installed" : "Install"}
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
                  {isStandalone ? "App Installed" : "Install App"}
                </p>
                <p className="mt-1 text-sm text-gray-500">
                  Open directly from your home screen for a native app-like experience.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPwaDialog(false)}
                className="rounded-full p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
                aria-label="Close install guide"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-green-100 bg-green-50/70 p-4">
              <p className="text-sm font-medium text-gray-800">Why Install</p>
              <ul className="mt-2 space-y-2 text-sm leading-6 text-gray-600">
                <li>1. One-tap access from your home screen — faster price checks &amp; favorites.</li>
                <li>2. Full-screen app-like experience with fewer browser distractions.</li>
                <li>3. Receive price update alerts and notifications after installation.</li>
              </ul>
            </div>

            <div className="mt-4 rounded-xl border border-gray-100 bg-gray-50 p-4 text-sm text-gray-600">
              {isStandalone ? (
                <p>This app is already installed. Open it from your home screen or app list.</p>
              ) : installPrompt ? (
                <p>Your browser supports direct installation. Tap the button below and follow the prompt.</p>
              ) : platformHint === "ios" ? (
                <div className="space-y-2">
                  <p>On iPhone / iPad, follow these steps:</p>
                  <p>1. Tap the Share button at the bottom or top of Safari.</p>
                  <p>2. Select &quot;Add to Home Screen&quot; from the menu.</p>
                  <p>3. Confirm the name and tap &quot;Add&quot; — the app icon will appear on your home screen.</p>
                </div>
              ) : platformHint === "android" ? (
                <div className="space-y-2">
                  <p>On Android, follow these steps:</p>
                  <p>1. Tap the menu icon in your browser&apos;s top-right corner.</p>
                  <p>2. Select &quot;Install App&quot; or &quot;Add to Home Screen&quot;.</p>
                  <p>3. Confirm when prompted — the app will open from your home screen.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <p>If the install prompt doesn&apos;t appear, install manually:</p>
                  <p>1. Click the install icon in the address bar, or open your browser menu.</p>
                  <p>2. Select &quot;Install App&quot; or &quot;Add to Home Screen&quot;.</p>
                  <p>3. Once installed, launch from your home screen or app list.</p>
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
                  {installPrompt ? "Install Now" : "How to Install"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowPwaDialog(false)}
                className="flex-1 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
