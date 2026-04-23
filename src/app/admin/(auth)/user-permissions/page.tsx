// src/app/admin/(auth)/user-permissions/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { Save, Search } from "lucide-react";
import { toast } from "react-hot-toast";
import {
  USER_FEATURE_KEYS,
  USER_FEATURE_LABELS,
  type UserFeatureKey,
} from "@/lib/user-feature-permission-keys";
import { formatDateTimeInShanghai } from "@/lib/date";

type PermissionMap = Record<UserFeatureKey, boolean>;

type UserPermissionRow = {
  userId: number;
  phone: string | null;
  role: string;
  permissions: PermissionMap;
  updatedAt: string | null;
};

function formatDateTime(value?: string | null) {
  return formatDateTimeInShanghai(value);
}

export default function AdminUserPermissionsPage() {
  const [rows, setRows] = useState<UserPermissionRow[]>([]);
  const [phoneKeyword, setPhoneKeyword] = useState("");
  const [activeKeyword, setActiveKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingUserId, setSavingUserId] = useState<number | null>(null);
  const [loadError, setLoadError] = useState("");

  const loadRows = useCallback(async (phone = "", attempt = 0) => {
    try {
      setLoading(true);
      setLoadError("");
      const keyword = phone.trim();
      const query = keyword ? `?phone=${encodeURIComponent(keyword)}` : "";
      const res = await fetch(`/api/admin/user-permissions${query}`, {
        cache: "no-store",
        credentials: "include",
      });
      const text = await res.text();
      const data = text ? JSON.parse(text) : {};

      if (!res.ok || data?.ok === false) {
        throw new Error(
          data?.msg ? `${data.msg}（HTTP ${res.status}）` : `加载失败（HTTP ${res.status}）`
        );
      }

      setActiveKeyword(keyword);
      setRows(Array.isArray(data?.rows) ? (data.rows as UserPermissionRow[]) : []);
    } catch (error) {
      if (attempt < 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 400));
        return loadRows(phone, attempt + 1);
      }

      console.error("加载前台用户权限失败:", error);
      const message = error instanceof Error ? error.message : "加载失败";
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  const updatePermission = (userId: number, featureKey: UserFeatureKey, enabled: boolean) => {
    setRows((prev) =>
      prev.map((row) =>
        row.userId === userId
          ? {
              ...row,
              permissions: {
                ...row.permissions,
                [featureKey]: enabled,
              },
            }
          : row
      )
    );
  };

  const saveRow = async (row: UserPermissionRow) => {
    try {
      setSavingUserId(row.userId);
      const res = await fetch("/api/admin/user-permissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: row.userId,
          permissions: row.permissions,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || data?.ok === false) {
        throw new Error(data?.msg || "保存失败");
      }

      setRows((prev) =>
        prev.map((item) =>
          item.userId === row.userId
            ? {
                ...item,
                permissions: data?.row?.permissions || item.permissions,
                updatedAt: data?.row?.updatedAt || item.updatedAt,
              }
            : item
        )
      );
      toast.success(`已保存 ${row.phone || `用户#${row.userId}`} 的权限`);
    } catch (error) {
      console.error("保存前台用户权限失败:", error);
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSavingUserId(null);
    }
  };

  return (
    <main className="p-4 md:p-8">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-bold leading-tight md:text-2xl">前台权限</h1>
          <p className="mt-2 text-sm text-gray-500">
            先显示全部前台用户，再按手机号搜索并单独开通收藏页顶部功能按钮。
          </p>
        </div>

        <form
          className="flex flex-col gap-3 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            void loadRows(phoneKeyword);
          }}
        >
          <label className="flex min-w-[240px] items-center gap-2 rounded-2xl border border-gray-200 bg-white px-3 py-2 shadow-sm">
            <Search className="h-4 w-4 text-gray-400" />
            <input
              value={phoneKeyword}
              onChange={(e) => {
                const nextValue = e.target.value;
                setPhoneKeyword(nextValue);
                if (!nextValue.trim() && activeKeyword) {
                  void loadRows("");
                }
              }}
              placeholder="输入手机号后点击搜索"
              className="w-full border-0 bg-transparent text-sm text-gray-900 outline-none"
            />
          </label>
          <button
            type="submit"
            className="rounded-2xl bg-gray-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-black"
          >
            搜索
          </button>
        </form>
      </div>

      <div className="mb-4 text-sm text-gray-500">
        当前共 {rows.length} 个前台用户{activeKeyword ? `，搜索手机号：${activeKeyword}` : ""}
      </div>

      {!!loadError && (
        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          用户权限列表加载失败：{loadError}
        </div>
      )}

      <div className="rounded-2xl border bg-white p-3 shadow-sm md:rounded-xl md:p-4">
        <div className="space-y-3 md:hidden">
          {loading ? (
            <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-400">
              正在加载用户权限...
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-400">
              {activeKeyword ? "未找到匹配的前台用户。" : "暂无前台用户。"}
            </div>
          ) : (
            rows.map((row) => (
              <div
                key={row.userId}
                className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-gray-400">用户 #{row.userId}</div>
                    <div className="mt-1 text-base font-bold text-gray-900">{row.phone || "—"}</div>
                  </div>
                  <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                    {row.role}
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  {USER_FEATURE_KEYS.map((featureKey) => (
                    <label
                      key={featureKey}
                      className="flex items-center justify-between gap-4 rounded-xl border border-gray-100 px-3 py-2"
                    >
                      <span className="text-sm font-medium text-gray-700">
                        {USER_FEATURE_LABELS[featureKey]}
                      </span>
                      <input
                        type="checkbox"
                        checked={row.permissions[featureKey]}
                        onChange={(e) => updatePermission(row.userId, featureKey, e.target.checked)}
                        className="h-4 w-4 rounded border-gray-300 text-gray-900 focus:ring-gray-900"
                      />
                    </label>
                  ))}
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 text-sm text-gray-500">
                  <span>更新时间：{formatDateTime(row.updatedAt)}</span>
                  <button
                    onClick={() => void saveRow(row)}
                    disabled={savingUserId === row.userId}
                    className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-3 py-2 font-semibold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:bg-gray-300"
                  >
                    <Save className="h-4 w-4" />
                    {savingUserId === row.userId ? "保存中..." : "保存"}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100 text-gray-700">
              <tr>
                <th className="px-4 py-3 text-center font-semibold">用户ID</th>
                <th className="px-4 py-3 text-left font-semibold">手机号</th>
                <th className="px-4 py-3 text-center font-semibold">role</th>
                {USER_FEATURE_KEYS.map((featureKey) => (
                  <th key={featureKey} className="px-4 py-3 text-center font-semibold">
                    {USER_FEATURE_LABELS[featureKey]}
                  </th>
                ))}
                <th className="px-4 py-3 text-center font-semibold">更新时间</th>
                <th className="w-[132px] px-4 py-3 text-center font-semibold">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={USER_FEATURE_KEYS.length + 5}
                    className="px-4 py-6 text-center text-gray-400"
                  >
                    正在加载用户权限...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={USER_FEATURE_KEYS.length + 5}
                    className="px-4 py-6 text-center text-gray-400"
                  >
                    {activeKeyword ? "未找到匹配的前台用户。" : "暂无前台用户。"}
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.userId} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-3 text-center">{row.userId}</td>
                    <td className="px-4 py-3">{row.phone || "—"}</td>
                    <td className="px-4 py-3 text-center">{row.role}</td>
                    {USER_FEATURE_KEYS.map((featureKey) => (
                      <td key={featureKey} className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={row.permissions[featureKey]}
                          onChange={(e) =>
                            updatePermission(row.userId, featureKey, e.target.checked)
                          }
                          className="h-4 w-4 rounded border-gray-300 text-gray-900 focus:ring-gray-900"
                        />
                      </td>
                    ))}
                    <td className="px-4 py-3 text-center text-gray-500">
                      {formatDateTime(row.updatedAt)}
                    </td>
                    <td className="w-[132px] px-4 py-3 text-center">
                      <button
                        onClick={() => void saveRow(row)}
                        disabled={savingUserId === row.userId}
                        className="inline-flex min-w-[88px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gray-900 px-4 py-2 font-semibold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:bg-gray-300"
                      >
                        <Save className="h-4 w-4" />
                        {savingUserId === row.userId ? "保存中..." : "保存"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
