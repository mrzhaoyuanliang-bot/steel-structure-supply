"use client";

import { useState, useEffect } from "react";
import { PlusCircle } from "lucide-react";

interface NewsItem {
  id: number;
  title: string;
  category: string;
  content?: string;
  keywords?: string;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
  status?: string;
}

export default function NewsPage() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<{
    id?: number;
    title: string;
    category: string;
    content: string;
    keywords: string;
    description: string;
  }>({
    title: "",
    category: "",
    content: "",
    keywords: "",
    description: "",
  });

  useEffect(() => {
    fetch("/api/admin/news")
      .then((res) => res.json())
      .then((data) => setNews(data))
      .catch(() => setNews([]));
  }, []);

  return (
    <main className="p-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">新闻管理（列表、发布、SEO 字段）</h1>
        <button
          onClick={() => setShowForm(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2"
        >
          <PlusCircle size={18} /> 发布新闻
        </button>
      </div>

      {/* ✅ 添加新闻表单弹窗 */}
      {showForm && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-lg p-6 w-[500px]">
            <h2 className="text-lg font-semibold mb-4">发布新新闻</h2>
            <div className="space-y-3">
              <input
                className="w-full border rounded p-2 text-sm"
                placeholder="新闻标题"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
              <input
                className="w-full border rounded p-2 text-sm"
                placeholder="分类"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              />
              <textarea
                className="w-full border rounded p-2 text-sm h-32"
                placeholder="正文内容（可支持 HTML）"
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
              />
              <input
                className="w-full border rounded p-2 text-sm"
                placeholder="SEO 关键词（keywords）"
                value={form.keywords}
                onChange={(e) => setForm({ ...form, keywords: e.target.value })}
              />
              <textarea
                className="w-full border rounded p-2 text-sm h-20"
                placeholder="SEO 描述（description）"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={() => setShowForm(false)}
                className="px-4 py-2 bg-gray-200 rounded-lg"
              >
                取消
              </button>
              <button
                onClick={async () => {
                  const method = form.id ? "PUT" : "POST";
                  const url = form.id ? `/api/admin/news/${form.id}` : "/api/admin/news";

                  const res = await fetch(url, {
                    method,
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(form),
                  });

                  if (res.ok) {
                    alert("✅ 新闻已保存！");
                    setShowForm(false);
                    setForm({
                      title: "",
                      category: "",
                      content: "",
                      keywords: "",
                      description: "",
                    });
                    // 重新加载新闻列表
                    const list = await fetch("/api/admin/news").then((r) => r.json());
                    setNews(list);
                  } else {
                    const err = await res.json();
                    alert("❌ 操作失败：" + err.error);
                  }
                }}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ✅ 新闻表格 */}
      <div className="bg-white border rounded-xl p-4 shadow-sm">
        <table className="min-w-full text-sm text-center">
          <thead className="bg-gray-100 text-gray-700 font-semibold">
            <tr>
              <th className="py-2 px-4">ID</th>
              <th className="py-2 px-4">标题</th>
              <th className="py-2 px-4">分类</th>
              <th className="py-2 px-4">发布日期</th>
              <th className="py-2 px-4">状态</th>
              <th className="py-2 px-4">操作</th>
            </tr>
          </thead>
          <tbody>
            {news.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-4 text-gray-400">
                  暂无新闻，请发布。
                </td>
              </tr>
            ) : (
              news.map((n) => (
                <tr key={n.id} className="border-t hover:bg-gray-50">
                  <td>{n.id}</td>
                  <td>{n.title}</td>
                  <td>{n.category}</td>
                  <td>{n.createdAt ? new Date(n.createdAt).toLocaleDateString() : "-"}</td>
                  <td>
                    <span className="px-2 py-1 text-xs rounded bg-green-100 text-green-700">
                      已发布
                    </span>
                  </td>
                  <td className="flex justify-center gap-3 py-2">
                    {/* 📝 编辑按钮 */}
                    <button
                      className="text-blue-600 hover:underline"
                      onClick={() => {
                        setForm({
                          title: n.title,
                          category: n.category || "",
                          content: n.content || "",
                          keywords: n.keywords || "",
                          description: n.description || "",
                        });
                        setShowForm(true);
                        setForm({ ...form, id: n.id });
                      }}
                    >
                      编辑
                    </button>

                    {/* 🗑 删除按钮 */}
                    <button
                      className="text-red-600 hover:underline"
                      onClick={async () => {
                        if (confirm(`确定要删除「${n.title}」吗？`)) {
                          const res = await fetch(`/api/admin/news/${n.id}`, {
                            method: "DELETE",
                          });
                          if (res.ok) {
                            alert("✅ 已删除！");
                            setNews(news.filter((x) => x.id !== n.id));
                          } else {
                            alert("❌ 删除失败");
                          }
                        }
                      }}
                    >
                      删除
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
