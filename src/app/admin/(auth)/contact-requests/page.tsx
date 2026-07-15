// src/app/admin/(auth)/contact-requests/page.tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { formatDateTimeInShanghai } from "@/lib/date";

function isPdfAttachment(url?: string | null) {
  return Boolean(url && /\.pdf(?:$|\?)/i.test(url));
}

export default function ContactRequestsPage() {
  const [data, setData] = useState<
    Array<{
      id: number;
      phone: string;
      message: string;
      imageUrl?: string;
      createdAt: string;
      status: "pending" | "resolved";
    }>
  >([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const pageSize = 10;

  const loadData = useCallback(
    async function () {
      setLoading(true);

      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        search,
      });
      const url = `/api/admin/contact-requests?${params.toString()}`;

      const res = await fetch(url);
      const json = await res.json();

      if (json.ok) {
        setData(json.items);
        setTotal(json.total);
      }

      setLoading(false);
    },
    [page, search]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function updateStatus(id: number, status: string) {
    await fetch(`/api/admin/contact-requests/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    window.dispatchEvent(new Event("gxt:contact-count-refresh"));
    loadData();
  }

  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-6 text-gray-800">📨 联系我们（查价请求）</h1>

      {/* 搜索框 */}
      <div className="mb-4 flex gap-3">
        <input
          placeholder="搜索手机号"
          className="border px-3 py-2 rounded-lg text-sm w-60"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button
          onClick={() => {
            setPage(1);
            loadData();
          }}
          className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm"
        >
          搜索
        </button>
      </div>

      {/* 列表 */}
      <div className="bg-white border rounded-xl shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-100 border-b text-gray-600">
              <th className="p-3 text-left">ID</th>
              <th className="p-3 text-left">手机号</th>
              <th className="p-3 text-left">内容</th>
              <th className="p-3 text-left">图片</th>
              <th className="p-3 text-left">状态</th>
              <th className="p-3 text-left">时间</th>
              <th className="p-3 text-left">操作</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="text-center py-6 text-gray-400">
                  加载中…
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-6 text-gray-400">
                  没有数据
                </td>
              </tr>
            ) : (
              data.map((item) => (
                <tr key={item.id} className="border-b">
                  <td className="p-3">{item.id}</td>
                  <td className="p-3">{item.phone}</td>
                  <td className="p-3 max-w-[200px] truncate">{item.message}</td>

                  {/* 图片 */}
                  <td className="p-3">
                    {item.imageUrl && isPdfAttachment(item.imageUrl) ? (
                      <a
                        href={item.imageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-blue-600 hover:underline"
                      >
                        查看 PDF
                      </a>
                    ) : item.imageUrl ? (
                      <Image
                        src={item.imageUrl}
                        alt=""
                        width={80}
                        height={80}
                        className="rounded-lg border cursor-pointer hover:opacity-80"
                        onClick={() => window.open(item.imageUrl, "_blank")}
                      />
                    ) : (
                      <span className="text-gray-400 text-xs">无</span>
                    )}
                  </td>

                  {/* 状态 */}
                  <td className="p-3">
                    {item.status === "pending" ? (
                      <span className="text-yellow-600 bg-yellow-50 px-2 py-1 rounded text-xs">
                        未处理
                      </span>
                    ) : (
                      <span className="text-green-600 bg-green-50 px-2 py-1 rounded text-xs">
                        已处理
                      </span>
                    )}
                  </td>

                  {/* 时间 */}
                  <td className="p-3 text-gray-500 text-xs">
                    {formatDateTimeInShanghai(item.createdAt)}
                  </td>

                  {/* 操作按钮 */}
                  <td className="p-3 space-x-2">
                    <Link
                      href={`/admin/contact-requests/${item.id}`}
                      className="inline-flex border border-gray-200 px-3 py-1 text-xs rounded hover:bg-gray-50"
                    >
                      查看详情
                    </Link>
                    {item.status === "pending" ? (
                      <button
                        onClick={() => updateStatus(item.id, "resolved")}
                        className="bg-green-600 text-white px-3 py-1 text-xs rounded"
                      >
                        标记已处理
                      </button>
                    ) : (
                      <button
                        onClick={() => updateStatus(item.id, "pending")}
                        className="bg-gray-400 text-white px-3 py-1 text-xs rounded"
                      >
                        设为未处理
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* 分页 */}
      <div className="flex items-center justify-between mt-4 text-sm">
        <button
          disabled={page === 1}
          onClick={() => setPage(page - 1)}
          className={`px-4 py-2 rounded ${
            page === 1 ? "bg-gray-200 text-gray-400" : "bg-white border hover:bg-gray-50"
          }`}
        >
          上一页
        </button>

        <span className="text-gray-500">
          第 {page} 页 / 共 {Math.ceil(total / pageSize)} 页
        </span>

        <button
          disabled={page >= Math.ceil(total / pageSize)}
          onClick={() => setPage(page + 1)}
          className={`px-4 py-2 rounded ${
            page >= Math.ceil(total / pageSize)
              ? "bg-gray-200 text-gray-400"
              : "bg-white border hover:bg-gray-50"
          }`}
        >
          下一页
        </button>
      </div>
    </div>
  );
}
