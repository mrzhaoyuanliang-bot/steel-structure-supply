// src/app/login/page.tsx
"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck, Heart, Receipt, Loader2, ArrowRight, CheckCircle2 } from "lucide-react";

type MeResp =
  | { ok: true; loggedIn: true; user: unknown }
  | { ok: false; loggedIn: false; user: null; msg?: string };

function isValidCnPhone(p: string) {
  const s = p.trim();
  return /^1\d{10}$/.test(s);
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginPageFallback />}>
      <LoginPageInner />
    </Suspense>
  );
}

function LoginPageFallback() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-gray-100 shadow-sm p-6">
        <div className="flex items-center gap-3">
          <Loader2 className="animate-spin text-gray-700" size={18} />
          <div className="text-sm font-semibold text-gray-600">正在检查登录状态…</div>
        </div>
        <div className="mt-3 text-xs text-gray-400">请稍候，系统正在为你准备登录体验。</div>
      </div>
    </main>
  );
}

function LoginPageInner() {
  const router = useRouter();
  const sp = useSearchParams();

  // ✅ 先取出来，避免 TS 认为 sp 可能是 null
  const nextParam = sp!.get("next") || "";

  const next = useMemo(() => {
    const raw = nextParam.trim() || "/";
    // ✅ 防止 open redirect，只允许站内路径
    if (!raw.startsWith("/")) return "/";
    if (raw.startsWith("//")) return "/";
    return raw;
  }, [nextParam]);

  const [checking, setChecking] = useState(true);
  const [, setLoggedIn] = useState(false);

  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");

  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const [msg, setMsg] = useState<string | null>(null);
  const [msgType, setMsgType] = useState<"info" | "success" | "error">("info");

  // ✅ 发送倒计时（更像上线产品）
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((v) => Math.max(0, v - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  // ============================================================
  // ✅ 1) 进入登录页：只做“是否已登录”的检查
  //    - 已登录：跳回 next
  //    - 未登录：停留在登录页
  // ============================================================
  useEffect(() => {
    let alive = true;

    (async () => {
      setChecking(true);
      try {
        const res = await fetch("/api/auth/me", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });

        if (res.status === 401) {
          if (!alive) return;
          setLoggedIn(false);
          return;
        }
        const data = (await res.json().catch(() => ({}))) as Partial<MeResp>;
        if (!alive) return;

        const record =
          data && typeof data === "object" ? (data as Record<string, unknown>) : null;
        const okLogged = !!(res.ok && record?.loggedIn === true);
        setLoggedIn(okLogged);

        // ✅ 只有“真的已登录”才跳回
        if (okLogged) {
          router.replace(next || "/");
          return;
        }
      } catch {
        if (!alive) return;
        setLoggedIn(false);
      } finally {
        if (!alive) return;
        setChecking(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [next, router]);

  // ============================================================
  // ✅ 2) 发送验证码
  // ============================================================
  const sendCode = async () => {
    setMsg(null);

    const p = phone.trim();
    if (!p) {
      setMsgType("error");
      setMsg("请输入手机号");
      return;
    }
    if (!isValidCnPhone(p)) {
      setMsgType("error");
      setMsg("手机号格式不正确（请填写 11 位手机号）");
      return;
    }
    if (cooldown > 0) return;

    setSending(true);
    try {
      const res = await fetch("/api/auth/send-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ phone: p }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) {
        setMsgType("error");
        setMsg(data?.msg || "发送失败，请稍后再试");
        return;
      }

      setMsgType("success");
      setMsg("验证码已发送，请注意查收短信");
      setCooldown(60);
    } catch {
      setMsgType("error");
      setMsg("发送失败，请检查网络后重试");
    } finally {
      setSending(false);
    }
  };

  // ============================================================
  // ✅ 3) 验证验证码：成功后才跳回 next
  //    - 成功后派发 gxt_login 事件 + refresh，Navbar 秒同步
  // ============================================================
  const verify = async () => {
    setMsg(null);

    const p = phone.trim();
    const c = code.trim();
    if (!p) {
      setMsgType("error");
      setMsg("请输入手机号");
      return;
    }
    if (!isValidCnPhone(p)) {
      setMsgType("error");
      setMsg("手机号格式不正确");
      return;
    }
    if (!c) {
      setMsgType("error");
      setMsg("请输入验证码");
      return;
    }

    setVerifying(true);
    try {
      const res = await fetch("/api/auth/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({ phone: p, code: c }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || data?.ok === false) {
        setMsgType("error");
        setMsg(data?.msg || "验证码错误或已过期，请重新获取");
        return;
      }

      setLoggedIn(true);
      setMsgType("success");
      setMsg("登录成功，正在跳转…");

      window.dispatchEvent(new Event("gxt_login"));
      router.refresh();
      router.replace(next || "/");
    } catch {
      setMsgType("error");
      setMsg("登录失败，请检查网络后重试");
    } finally {
      setVerifying(false);
    }
  };

  const benefitItems = useMemo(
    () => [
      {
        icon: <Receipt className="text-gray-700" size={18} />,
        title: "查看不含税价",
        desc: "登录后可展示不含税报价，便于快速核算成本。",
      },
      {
        icon: <Heart className="text-gray-700" size={18} />,
        title: "一键收藏报价",
        desc: "收藏常用规格，后续查价更快、更省时间。",
      },
      {
        icon: <ShieldCheck className="text-gray-700" size={18} />,
        title: "报价更稳定",
        desc: "支持跨设备同步收藏与浏览记录（后续逐步开放）。",
      },
    ],
    []
  );

  const canSend = isValidCnPhone(phone) && cooldown === 0 && !sending;
  const canLogin = isValidCnPhone(phone) && code.trim().length > 0 && !verifying;

  if (checking) return <LoginPageFallback />;

  return (
    <main className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-3xl grid md:grid-cols-2 gap-6">
        {/* 左侧：权益说明（上线标准） */}
        <div className="order-2 md:order-1 bg-white rounded-3xl shadow-sm border border-gray-100 p-6 md:p-8">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-yellow-50 border border-yellow-100 text-yellow-700 text-xs font-black">
            <CheckCircle2 size={14} />
            登录后解锁更多功能
          </div>

          <h1 className="mt-3 text-2xl font-black text-gray-900">登录钢信通</h1>
          <p className="mt-2 text-sm text-gray-500 leading-relaxed">
            用手机号快速登录，系统将为你保存常用规格、收藏报价，并在登录后展示不含税价，查价更快。
          </p>

          <div className="mt-5 space-y-3">
            {benefitItems.map((it) => (
              <div
                key={it.title}
                className="flex gap-3 p-3 rounded-2xl bg-gray-50 border border-gray-100"
              >
                <div className="w-9 h-9 rounded-xl bg-white border border-gray-100 flex items-center justify-center">
                  {it.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-black text-gray-900">{it.title}</div>
                  <div className="mt-0.5 text-xs text-gray-500">{it.desc}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 text-[11px] text-gray-400">
            登录即表示你同意我们使用必要的 Cookie 用于保持登录状态与收藏功能。
          </div>
        </div>

        {/* 右侧：登录表单 */}
        <div className="order-1 md:order-2 bg-white rounded-3xl shadow-sm border border-gray-100 p-6 md:p-8">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-lg font-black text-gray-900">手机号登录</div>
              <div className="mt-1 text-xs text-gray-500 truncate">
                登录后将自动返回：<span className="font-semibold text-gray-700">{next}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => router.replace("/")}
              className="shrink-0 inline-flex items-center gap-2 px-3 py-2 rounded-2xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50"
              title="返回首页"
            >
              返回
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="mt-6 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">手机号</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, ""))}
                placeholder="请输入 11 位手机号"
                className="w-full h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100"
                inputMode="numeric"
                autoComplete="tel"
              />
            </div>

            <div className="grid grid-cols-[1fr_auto] gap-2">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">验证码</label>
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, ""))}
                  placeholder="短信验证码"
                  className="w-full h-11 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                />
              </div>

              <button
                type="button"
                onClick={sendCode}
                disabled={!canSend}
                className="mt-6 h-11 px-4 rounded-2xl border border-gray-200 text-sm font-black text-gray-800 hover:bg-gray-50 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {sending ? "发送中…" : cooldown > 0 ? `${cooldown}s` : "发送验证码"}
              </button>
            </div>

            {msg ? (
              <div
                className={`text-xs border rounded-2xl px-4 py-3 ${
                  msgType === "success"
                    ? "bg-emerald-50 border-emerald-100 text-emerald-700"
                    : msgType === "error"
                      ? "bg-rose-50 border-rose-100 text-rose-700"
                      : "bg-gray-50 border-gray-200 text-gray-700"
                }`}
              >
                {msg}
              </div>
            ) : null}

            <button
              type="button"
              onClick={verify}
              disabled={!canLogin}
              className="w-full h-11 rounded-2xl bg-yellow-400 text-black font-extrabold text-sm hover:bg-yellow-300 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {verifying ? "登录中…" : "登录"}
            </button>

            <button
              type="button"
              onClick={() => router.replace("/")}
              className="w-full h-11 rounded-2xl border border-gray-200 text-sm font-bold text-gray-700 hover:bg-gray-50"
            >
              返回首页
            </button>

            {/* ✅ 上线提示：更像产品，而不是开发提示 */}
            <div className="pt-2 text-[11px] text-gray-400 leading-relaxed">
              收不到短信？请确认手机号无误，或稍后再试。如需帮助可联系：页面底部“联系我们”。
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
