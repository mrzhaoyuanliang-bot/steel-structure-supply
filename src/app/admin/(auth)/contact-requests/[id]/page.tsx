// src/app/admin/(auth)/contact-requests/[id]/page.tsx
"use client";

import Image from "next/image";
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
    created_at: string;
    status: "pending" | "done";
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
    await fetch(`/api/admin/contact-requests/${id}`, {
      method: "PATCH",
    });
    load();
  };

  if (!item) return <div className="p-10 text-gray-600">加载中...</div>;

  return (
    <main className="p-8 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">咨询详情</h1>

      <div className="space-y-4 bg-white p-6 rounded-lg shadow">
        <p>
          <strong>手机号：</strong> {item.phone}
        </p>
        <p>
          <strong>需求：</strong> {item.message || "无"}
        </p>

        {item.imageUrl && (
          <div>
            <strong>图片：</strong>
            <Image
              src={item.imageUrl}
              alt="用户上传的图片"
              width={256}
              height={256}
              className="w-64 rounded border mt-2 h-auto"
            />
          </div>
        )}

        <p>
          <strong>时间：</strong>
          {formatDateTimeInShanghai(item.created_at)}
        </p>

        <p>
          <strong>状态：</strong>
          {item.status === "done" ? (
            <span className="text-green-600">已处理</span>
          ) : (
            <span className="text-orange-500">未处理</span>
          )}
        </p>

        {item.status !== "done" && (
          <button onClick={markDone} className="bg-green-600 text-white px-4 py-2 rounded mt-4">
            标记为已处理
          </button>
        )}
      </div>
    </main>
  );
}
