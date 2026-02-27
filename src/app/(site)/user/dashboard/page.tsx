// src/app/(site)/user/dashboard/page.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, LogOut, FileText, ArrowRight } from "lucide-react";

type MeResp = {
  ok?: boolean;
  loggedIn?: boolean;
  phone?: string | null;
  user?: { phone?: string | null; role?: string | null } | null;
  msg?: string;
};

function getCurrentPathWithQuery() {
  if (typeof window === "undefined") return "/me";
  return `${window.location.pathname}${window.location.search || ""}${window.location.hash || ""}`;
}

export default function DashboardPage() {
  const router = useRouter();
  const [userLabel, setUserLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;

    const run = async () => {
      try {
        const res = await fetch("/api/auth/me", {
          credentials: "include",
          cache: "no-store",
        });

        if (res.status === 401) {
          if (!alive) return;
          const next = getCurrentPathWithQuery();
          router.replace(`/login?next=${encodeURIComponent(next)}`);
          return;
        }
        const data = (await res.json().catch(() => ({}))) as MeResp;
        if (!alive) return;

        // ✅ 统一用 loggedIn 判断
        if (!res.ok || !data?.loggedIn) {
          const next = getCurrentPathWithQuery();
          router.replace(`/login?next=${encodeURIComponent(next)}`);
          return;
        }

        const phone = data?.user?.phone || data?.phone || null;
        setUserLabel(phone || "用户");
      } catch {
        if (!alive) return;
        const next = getCurrentPathWithQuery();
        router.replace(`/login?next=${encodeURIComponent(next)}`);
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    };

    run();

    return () => {
      alive = false;
    };
  }, [router]);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });
    } catch {
      // ignore
    } finally {
      window.dispatchEvent(new Event("gxt_logout"));
      router.replace("/");
      router.refresh();
    }
  };

  if (loading) return null;
  if (!userLabel) return null;

  return (
    <main className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-gray-100 flex flex-col items-center py-20 px-4">
      <div className="w-full max-w-3xl bg-white rounded-2xl shadow-xl p-10 text-center border border-gray-100">
        <h1 className="text-3xl font-extrabold text-gray-800 mb-2">欢迎回来，{userLabel}！</h1>
        <p className="text-gray-500 mb-10">
          这里是您的个人中心，可以查看收藏、最新报价与系统通知。
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Link
            href="/favorites"
            className="group bg-pink-50 hover:bg-pink-100 p-6 rounded-xl border border-pink-200 transition text-center"
          >
            <Heart
              size={32}
              className="text-pink-500 mx-auto mb-3 group-hover:scale-110 transition-transform"
            />
            <h3 className="text-lg font-semibold text-gray-800 mb-1">我的收藏</h3>
            <p className="text-sm text-gray-500">查看关注的产品和最新报价</p>
          </Link>

          <Link
            href="/prices"
            className="group bg-green-50 hover:bg-green-100 p-6 rounded-xl border border-green-200 transition text-center"
          >
            <FileText
              size={32}
              className="text-green-600 mx-auto mb-3 group-hover:scale-110 transition-transform"
            />
            <h3 className="text-lg font-semibold text-gray-800 mb-1">最新报价</h3>
            <p className="text-sm text-gray-500">浏览今日各厂家带钢、方管行情</p>
          </Link>

          <button
            onClick={handleLogout}
            className="group bg-red-50 hover:bg-red-100 p-6 rounded-xl border border-red-200 transition text-center w-full"
          >
            <LogOut
              size={32}
              className="text-red-500 mx-auto mb-3 group-hover:rotate-12 transition-transform"
            />
            <h3 className="text-lg font-semibold text-gray-800 mb-1">退出登录</h3>
            <p className="text-sm text-gray-500">安全退出系统</p>
          </button>
        </div>

        <div className="mt-10 text-sm text-gray-400 flex items-center justify-center space-x-1">
          <span>继续探索钢信通平台</span>
          <ArrowRight size={16} className="text-gray-400" />
        </div>
      </div>
    </main>
  );
}
