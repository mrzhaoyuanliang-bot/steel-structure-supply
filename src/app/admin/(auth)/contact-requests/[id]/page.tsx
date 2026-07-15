// src/app/admin/(auth)/contact-requests/[id]/page.tsx
"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import { formatDateTimeInShanghai } from "@/lib/date";

export default function RequestDetail() {
  const params = useParams();
  const id = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const [item, setItem] = useState<{
    phone: string;
    message: string;
    imageUrl?: string;
    createdAt: string;
    status: "pending" | "resolved";
  } | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/contact-requests/${id}`);
    const data = await res.json();
    if (data.ok) setItem(data.item);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const markDone = async () => {
    await fetch(`/api/admin/contact-requests/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "resolved" }),
    });
    window.dispatchEvent(new Event("gxt:contact-count-refresh"));
    load();
  };

  if (!item) return <div className="p-10 text-gray-600">加载中...</div>;

  return (
    <main className="p-8 max-w-3xl mx-auto">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">咨询详情</h1>
        <Link href="/admin/contact-requests" className="text-sm text-gray-500 hover:text-gray-900">
          返回询盘列表
        </Link>
      </div>

      <div className="space-y-4 bg-white p-6 rounded-lg shadow">
        <p>
          <strong>手机号：</strong> {item.phone}
        </p>
        <p>
          <strong>需求：</strong> {item.message || "无"}
        </p>

        {item.imageUrl && /\.pdf(?:$|\?)/i.test(item.imageUrl) ? (
          <div>
            <strong>附件：</strong>
            <a
              href={item.imageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-2 text-blue-600 hover:underline"
            >
              打开或下载 PDF
            </a>
          </div>
        ) : item.imageUrl ? (
          <div>
            <strong>附件图片：</strong>
            <a href={item.imageUrl} target="_blank" rel="noopener noreferrer">
              <Image
                src={item.imageUrl}
                alt="用户上传的询盘附件"
                width={256}
                height={256}
                className="w-64 rounded border mt-2 h-auto"
              />
            </a>
          </div>
        ) : null}

        <p>
          <strong>时间：</strong>
          {formatDateTimeInShanghai(item.createdAt)}
        </p>

        <p>
          <strong>状态：</strong>
          {item.status === "resolved" ? (
            <span className="text-green-600">已处理</span>
          ) : (
            <span className="text-orange-500">未处理</span>
          )}
        </p>

        {item.status !== "resolved" && (
          <button onClick={markDone} className="bg-green-600 text-white px-4 py-2 rounded mt-4">
            标记为已处理
          </button>
        )}
      </div>
    </main>
  );
}
