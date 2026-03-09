"use client";

import { useEffect, useState } from "react";
import { PlusCircle, Trash2 } from "lucide-react";

interface AdminUser {
  id: number;
  username: string;
  role: string;
  last_login: string | null;
  created_at: string;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ username: "", password: "", role: "editor" });
  const [message, setMessage] = useState("");

  async function loadUsers() {
    try {
      const res = await fetch("/api/admin/users");
      const data = await res.json();

      // ✅ 防御性判断：确保最终是数组
      const safeUsers = Array.isArray(data) ? data : Array.isArray(data.users) ? data.users : [];

      setUsers(safeUsers);
    } catch (error) {
      console.error("加载用户列表失败:", error);
      setUsers([]); // 防止报错
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  async function handleAdd() {
    if (!form.username || !form.password) {
      setMessage("⚠️ 请填写完整信息");
      return;
    }
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const result = await res.json();
    if (result.ok) {
      setMessage("✅ 管理员添加成功！");
      setShowForm(false);
      loadUsers();
    } else {
      setMessage("❌ 操作失败");
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("确定要删除该管理员吗？")) return;
    await fetch(`/api/admin/users?id=${id}`, { method: "DELETE" });
    loadUsers();
  }

  return (
    <main className="p-4 md:p-8">
      <div className="mb-6 flex items-start justify-between gap-3">
        <h1 className="max-w-[220px] text-3xl leading-tight font-bold md:max-w-none md:text-2xl">
          管理员（账号 / 权限 / 日志）
        </h1>
        <button
          onClick={() => setShowForm(true)}
          className="shrink-0 rounded-2xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 md:px-4 md:py-2 md:rounded-lg flex items-center gap-2"
        >
          <PlusCircle size={18} /> 添加管理员
        </button>
      </div>

      {message && (
        <div className="p-3 mb-4 rounded-md text-sm bg-gray-50 border border-gray-200">
          {message}
        </div>
      )}

      {/* ✅ 添加弹窗 */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-3">
          <div className="max-h-[90vh] w-full max-w-[400px] overflow-y-auto rounded-2xl bg-white p-4 shadow-lg md:rounded-xl md:p-6">
            <h2 className="text-lg font-semibold mb-4">添加管理员</h2>
            <div className="space-y-3">
              <input
                className="w-full border rounded p-2 text-sm"
                placeholder="用户名"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
              />
              <input
                className="w-full border rounded p-2 text-sm"
                placeholder="密码"
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <select
                className="w-full border rounded p-2 text-sm"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                <option value="superadmin">超级管理员</option>
                <option value="editor">编辑</option>
                <option value="viewer">只读</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={() => setShowForm(false)}
                className="px-4 py-2 bg-gray-200 rounded-lg"
              >
                取消
              </button>
              <button
                onClick={handleAdd}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ✅ 管理员表格 */}
      <div className="rounded-2xl border bg-white p-3 shadow-sm md:rounded-xl md:p-4">
        <div className="md:hidden space-y-3">
          {users.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-400">
              暂无管理员数据，请添加。
            </div>
          ) : (
            users.map((u) => (
              <div key={u.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-gray-400">#{u.id}</div>
                    <div className="mt-1 text-base font-bold text-gray-900">{u.username}</div>
                  </div>
                  <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                    {u.role}
                  </span>
                </div>

                <div className="mt-3 space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-gray-400">上次登录</span>
                    <span className="font-medium text-gray-700 text-right">
                      {u.last_login || "—"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-gray-400">创建时间</span>
                    <span className="font-medium text-gray-700">{u.created_at.slice(0, 10)}</span>
                  </div>
                </div>

                <button
                  onClick={() => handleDelete(u.id)}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600"
                >
                  <Trash2 size={16} /> 删除
                </button>
              </div>
            ))
          )}
        </div>

        <table className="hidden min-w-full text-sm text-center md:table">
          <thead className="bg-gray-100 text-gray-700 font-semibold">
            <tr>
              <th className="py-2 px-4">ID</th>
              <th className="py-2 px-4">用户名</th>
              <th className="py-2 px-4">角色</th>
              <th className="py-2 px-4">上次登录</th>
              <th className="py-2 px-4">创建时间</th>
              <th className="py-2 px-4">操作</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-4 text-gray-400">
                  暂无管理员数据，请添加。
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} className="border-t hover:bg-gray-50">
                  <td>{u.id}</td>
                  <td>{u.username}</td>
                  <td>{u.role}</td>
                  <td>{u.last_login || "—"}</td>
                  <td>{u.created_at.slice(0, 10)}</td>
                  <td>
                    <button
                      onClick={() => handleDelete(u.id)}
                      className="text-red-600 hover:text-red-800 flex items-center gap-1 justify-center"
                    >
                      <Trash2 size={16} /> 删除
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
