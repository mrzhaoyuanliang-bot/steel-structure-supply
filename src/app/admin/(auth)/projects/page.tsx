// src/app/admin/projects/page.tsx
"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

type Project = {
  id: number;
  code: string;
  title: string;
  summary: string | null;
  heroImage: string | null;
  heroImageThumb: string | null;
  sort: number;
  isPublished: boolean;
  updatedAt: string;
};

export default function AdminProjectsPage() {
  const [rows, setRows] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const r = await fetch("/api/admin/projects", { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    setRows((d?.rows || []) as Project[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-gray-900">项目管理</h1>
        <Link
          href="/admin/projects/new"
          className="rounded-xl bg-gray-900 text-white px-4 py-2 text-sm font-semibold hover:bg-gray-800"
        >
          新建项目
        </Link>
      </div>

      <div className="mt-4 rounded-2xl border border-gray-200 bg-white overflow-hidden">
        <div className="px-4 py-3 bg-gray-50 border-b text-sm font-semibold text-gray-700">
          {loading ? "加载中…" : `共 ${rows.length} 条`}
        </div>

        <div className="divide-y">
          {rows.map((p) => (
            <Link
              key={p.id}
              href={`/admin/projects/${p.id}`}
              className="block px-4 py-4 hover:bg-yellow-50 transition"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-base font-extrabold text-gray-900">
                    {p.title}
                    {!p.isPublished ? (
                      <span className="ml-2 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold text-gray-600">
                        未发布
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 text-xs text-gray-500">
                    code：{p.code} · sort：{p.sort}
                  </div>
                  <div className="mt-2 text-sm text-gray-600 line-clamp-2">{p.summary || "—"}</div>
                </div>

                {p.heroImageThumb || p.heroImage ? (
                  <Image
                    src={p.heroImageThumb || p.heroImage}
                    className="w-28 h-16 object-cover rounded-xl border border-gray-200"
                    alt=""
                    width={112}
                    height={64}
                  />
                ) : (
                  <div className="w-28 h-16 rounded-xl border border-dashed border-gray-200 bg-gray-50 flex items-center justify-center text-xs text-gray-400">
                    无封面
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
