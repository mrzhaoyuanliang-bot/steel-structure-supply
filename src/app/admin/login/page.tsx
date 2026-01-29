"use client";

import { useState } from "react";

export default function AdminLoginPage() {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const isSuccess = message.includes("成功");
  const isError = message.includes("错误") || message.includes("⚠️") || message.includes("❌");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setMessage("⚠️ 请输入后台密码");
      return;
    }

    setLoading(true);
    setMessage("正在验证中...");

    try {
      // 假设 /api/admin/auth/login 是您的管理员登录 API 路由
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      const data = await res.json();

      if (res.ok && data.ok) {
        setMessage("✅ 登录成功，正在跳转后台...");

        // ----------------------------------------------------
        // ✅ 优化点：移除 1000ms 延迟，实现即时跳转
        // ----------------------------------------------------
        window.location.href = "/admin"; // 立即跳转

        // 以前的代码是：
        // setTimeout(() => {
        //   window.location.href = "/admin";
        // }, 1000);
      } else {
        setMessage("❌ " + (data.msg || "密码错误"));
      }
    } catch (err) {
      console.error(err);
      setMessage("⚠️ 网络错误，请稍后再试");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main
      className="relative min-h-screen overflow-hidden bg-gradient-to-br from-amber-50 via-slate-50 to-emerald-50"
      style={
        {
          "--title-font": "'Source Han Serif SC','Songti SC','STSong',serif",
          "--body-font": "'PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif",
        } as React.CSSProperties
      }
    >
      <div className="pointer-events-none absolute -top-24 -left-16 h-72 w-72 rounded-full bg-amber-200/40 blur-3xl" />
      <div className="pointer-events-none absolute top-24 -right-10 h-80 w-80 rounded-full bg-emerald-200/40 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 left-1/2 h-80 w-[26rem] -translate-x-1/2 rounded-full bg-slate-200/50 blur-3xl" />

      <div className="relative mx-auto flex min-h-screen max-w-6xl items-center px-6 py-16">
        <div className="grid w-full gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-3 rounded-full border border-black/10 bg-white/80 px-4 py-2 text-xs font-semibold text-gray-700 shadow-sm">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.7)]" />
              管理后台 · 安全登录
            </div>
            <h1
              className="text-4xl sm:text-5xl lg:text-6xl font-black leading-[1.04] text-gray-900"
              style={{ fontFamily: "var(--title-font)" }}
            >
              钢信通
              <span className="block text-emerald-700">内容与报价中枢</span>
            </h1>
            <p
              className="text-base sm:text-lg text-gray-600 leading-relaxed max-w-xl"
              style={{ fontFamily: "var(--body-font)" }}
            >
              进入后台后可管理产品、基础价、行情与内容发布。请使用管理员密码登录以确保数据安全。
            </p>

            <div className="grid gap-3 sm:grid-cols-2 max-w-xl">
              <div className="rounded-2xl border border-white/70 bg-white/80 px-4 py-4 shadow-sm">
                <div className="text-xs text-gray-500">权限范围</div>
                <div className="mt-1 text-sm font-bold text-gray-900">产品 · 价格 · 新闻</div>
              </div>
              <div className="rounded-2xl border border-white/70 bg-white/80 px-4 py-4 shadow-sm">
                <div className="text-xs text-gray-500">登录保护</div>
                <div className="mt-1 text-sm font-bold text-gray-900">12 小时有效</div>
              </div>
            </div>
          </div>

          <div className="relative">
            <div className="absolute -inset-4 rounded-[32px] bg-gradient-to-br from-white/40 to-emerald-50/40 blur-xl" />
            <div className="relative rounded-[28px] border border-white/70 bg-white/90 p-8 shadow-[0_20px_60px_rgba(15,23,42,0.12)] backdrop-blur">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white text-lg font-black">
                  GX
                </div>
                <div>
                  <div className="text-sm font-semibold text-gray-500">管理员登录</div>
                  <div
                    className="text-2xl font-extrabold text-gray-900"
                    style={{ fontFamily: "var(--title-font)" }}
                  >
                    Admin Console
                  </div>
                </div>
              </div>

              <form onSubmit={handleLogin} className="mt-8 space-y-5">
                <label className="block text-sm font-semibold text-gray-700">后台密码</label>
                <div className="relative">
                  <input
                    type="password"
                    placeholder="请输入后台密码"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-base font-semibold text-gray-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                  />
                  <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                    仅限管理员
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-2xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 py-3 text-base font-extrabold text-white shadow-lg shadow-emerald-200/60 transition hover:brightness-110 disabled:opacity-60"
                >
                  {loading ? "正在登录..." : "进入后台"}
                </button>
              </form>

              {message && (
                <div
                  className={`mt-5 rounded-2xl border px-4 py-3 text-sm font-semibold ${
                    isSuccess
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : isError
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-gray-200 bg-gray-50 text-gray-600"
                  }`}
                >
                  {message}
                </div>
              )}

              <div className="mt-6 text-xs text-gray-500 leading-relaxed">
                登录即表示你有权限访问后台数据。请在安全的网络环境中操作。
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
