// src/components/ClientProviders.tsx
"use client";

import { Suspense, useEffect } from "react";
import { Toaster } from "react-hot-toast";

import { AiContextProvider } from "@/providers/AIContextProvider";
import { useAiMemorySync } from "@/hooks/useAiMemorySync";
import { useAiContextLoader } from "@/hooks/useAiContextLoader";
import usePageContextWatcher from "@/hooks/usePageContextWatcher";
import useUserIntent from "@/hooks/useUserIntent";
import useUserBehavior from "@/hooks/useUserBehavior";

import AiSmartHint from "@/components/AiSmartHint";

function AiBootstrapper() {
  useAiMemorySync();
  useAiContextLoader();
  usePageContextWatcher();
  useUserIntent();
  useUserBehavior();
  return null;
}

export default function ClientProviders({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    console.log("🌐 ClientProviders 加载成功 ✅");
  }, []);

  return (
    <>
      <AiContextProvider>
        {children}
        {/* 隔离 useSearchParams 等可能触发的挂起，避免整页首屏被阻塞 */}
        <Suspense fallback={null}>
          <AiBootstrapper />
        </Suspense>
        <AiSmartHint />
      </AiContextProvider>

      <Toaster
        position="top-right"
        toastOptions={{
          duration: 2000,
          style: { fontSize: "14px" },
        }}
      />

      {/* 全站自动行为采集脚本 */}
      <script
        dangerouslySetInnerHTML={{
          __html: `
            (function () {
              const API = "/api/behavior";

              const getUserId = () => {
                let id = localStorage.getItem("gxt_user_id");
                if (!id) {
                  id = "guest-" + Math.random().toString(36).substring(2) + Date.now();
                  localStorage.setItem("gxt_user_id", id);
                }
                return id;
              };

              const userId = getUserId();
              const ua = navigator.userAgent || "";
              const device = /iPhone|Android|Mobile/i.test(ua) ? "Mobile" : "Desktop";
              const os = navigator.platform || "";
              const browser = (() => {
                if (ua.includes("Chrome")) return "Chrome";
                if (ua.includes("Safari")) return "Safari";
                if (ua.includes("Firefox")) return "Firefox";
                return "Unknown";
              })();

              const sourceUrl = document.referrer || "";
              const enterTime = Date.now();

              function track(data) {
                fetch(API, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    userId,
                    ua,
                    device,
                    os,
                    browser,
                    sourceUrl,
                    ...data
                  })
                }).catch(() => {});
              }

              track({ page: window.location.pathname, behavior: "page_view" });

              document.addEventListener("click", (e) => {
                const el = e.target.closest("[data-track]");
                if (!el) return;
                track({
                  page: window.location.pathname,
                  behavior: el.getAttribute("data-track"),
                  detail: el.getAttribute("data-track-detail") || "",
                  productId: el.getAttribute("data-track-product") || null,
                  specification: el.getAttribute("data-track-spec") || null
                });
              });

              if (navigator.geolocation) {
                navigator.geolocation.getCurrentPosition(
                  (pos) => track({ behavior: "geo", latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
                  () => {},
                  { enableHighAccuracy: false, timeout: 3000 }
                );
              }
            })();
          `,
        }}
      />
    </>
  );
}
