// src/app/(site)/me/page.tsx
"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  User2,
  Heart,
  FileText,
  History,
  Settings,
  LogOut,
  Sparkles,
  FolderKanban,
} from "lucide-react";
import PwaInstallCard from "@/components/site/PwaInstallCard";
import type { UserFeatureKey } from "@/lib/user-feature-permission-keys";

interface UserInfo {
  id: number;
  phone: string;
  role: string;
}

type PermissionMap = Record<UserFeatureKey, boolean>;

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
  const [permissions, setPermissions] = useState<PermissionMap | null>(null);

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
          const permissionsRes = await fetch("/api/auth/feature-permissions", {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          });
          const permissionsData = await permissionsRes.json().catch(() => ({}));
          if (alive && permissionsRes.ok && permissionsData?.ok && permissionsData?.permissions) {
            setPermissions(permissionsData.permissions as PermissionMap);
          } else if (alive) {
            setPermissions(null);
          }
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

  const canAccessSalesDocuments = permissions?.["sales.documents"] === true;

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
              label="理论重量计算"
              desc="快速进入基础价格类理论重量计算页面。"
              href="/weights/universal?mode=base"
            />

            {canAccessSalesDocuments ? (
              <FeatureCard
                icon={<FolderKanban size={18} />}
                label="销售单据"
                desc="集中查看合同、留货、装车、发货、结算和回款列表。"
                href="/me/sales-documents"
              />
            ) : null}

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

            <PwaInstallCard />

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
    </main>
  );
}
