// src/app/admin/projects/[id]/page.tsx
"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";

type Project = {
  id: number;
  code: string;
  title: string;
  summary: string | null;
  heroImage: string | null;
  heroImageThumb: string | null;
  galleryJson: string[] | null;
  galleryThumbJson?: Array<{ original: string; thumbnail: string }> | null;
  contentMd: string | null;
  sort: number;
  isPublished: boolean;
};

export default function AdminProjectEditPage() {
  const params = useParams();
  const rawId = (params as { id?: string | string[] })?.id;
  const id = Number(Array.isArray(rawId) ? rawId[0] : rawId);
  const router = useRouter();

  const [row, setRow] = useState<Project | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/projects/${id}`, { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!d?.ok) return alert(d?.error || "加载失败");
    setRow(d.row as Project);
  }, [id]);

  useEffect(() => {
    if (Number.isFinite(id)) load();
  }, [id, load]);

  const canSave = useMemo(() => !!row?.code && !!row?.title, [row]);

  const save = async () => {
    if (!row) return;
    setSaving(true);
    const r = await fetch(`/api/admin/projects/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(row),
    });
    const d = await r.json().catch(() => ({}));
    setSaving(false);
    if (!d?.ok) return alert(d?.error || "保存失败");
    setRow(d.row);
    alert("已保存");
  };

  const del = async () => {
    if (!confirm("确定删除该项目？不可恢复")) return;
    const r = await fetch(`/api/admin/projects/${id}`, { method: "DELETE" });
    const d = await r.json().catch(() => ({}));
    if (!d?.ok) return alert(d?.error || "删除失败");
    router.push("/admin/projects");
  };

  const upload = async (
    file: File,
    folder: "covers" | "gallery"
  ): Promise<{ url: string; thumbUrl: string } | null> => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", folder);

    const r = await fetch("/api/admin/files/upload", { method: "POST", body: fd });
    const d = await r.json().catch(() => ({}));
    if (!d?.ok) {
      alert(d?.error || "上传失败");
      return null;
    }
    return { url: String(d.url || ""), thumbUrl: String(d.thumbUrl || "") };
  };

  if (!row) {
    return <main className="mx-auto max-w-3xl px-4 py-10 text-gray-500">加载中…</main>;
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">编辑项目</h1>
          <div className="mt-1 text-xs text-gray-500">id: {row.id}</div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={save}
            disabled={!canSave || saving}
            className="rounded-xl bg-gray-900 text-white px-4 py-2 text-sm font-semibold hover:bg-gray-800 disabled:opacity-50"
          >
            {saving ? "保存中…" : "保存"}
          </button>
          <button
            onClick={del}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            删除
          </button>
        </div>
      </div>

      <div className="mt-5 grid gap-4 rounded-2xl border border-gray-200 bg-white p-5">
        <Input
          label="code（唯一）"
          value={row.code}
          onChange={(v) => setRow({ ...row, code: v })}
        />
        <Input label="标题" value={row.title} onChange={(v) => setRow({ ...row, title: v })} />
        <Input
          label="一句话简介"
          value={row.summary || ""}
          onChange={(v) => setRow({ ...row, summary: v })}
        />

        <div className="grid md:grid-cols-[1fr_220px] gap-3 items-start">
          <div>
            <div className="text-sm font-semibold text-gray-700 mb-1">封面图 heroImage</div>
            <input
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-200"
              value={row.heroImage || ""}
              onChange={(e) => setRow({ ...row, heroImage: e.target.value })}
              placeholder="/uploads/projects/covers/xxx.jpg"
            />

            <div className="mt-2 flex items-center gap-2">
              <label className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer">
                上传封面图
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const res = await upload(f, "covers");
                    if (!res || !res.url) {
                      e.target.value = "";
                      return;
                    }
                    setRow({
                      ...row,
                      heroImage: res.url,
                      heroImageThumb: res.thumbUrl || row.heroImageThumb || null,
                    });
                    e.target.value = "";
                  }}
                />
              </label>

              <label className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer">
                上传内容图片（插入 MD）
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const res = await upload(f, "gallery");
                    if (!res || !res.url) {
                      e.target.value = "";
                      return;
                    }
                    const insert = `\n\n![](${res.url})\n`;
                    setRow({ ...row, contentMd: (row.contentMd || "") + insert });
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-gray-50 overflow-hidden">
            {row.heroImage ? (
              <div className="relative">
                <Image
                  src={row.heroImage}
                  className="w-full h-[140px] object-cover"
                  alt={`${row.title} 封面图`}
                  width={200}
                  height={140}
                />
                <button
                  type="button"
                  onClick={() =>
                    setRow({ ...row, heroImage: null, heroImageThumb: null })
                  }
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-red-500 text-white flex items-center justify-center text-sm hover:bg-red-600"
                  title="删除封面"
                >
                  ×
                </button>
              </div>
            ) : (
              <div className="w-full h-[140px] flex items-center justify-center text-xs text-gray-400">
                无封面
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="sort（越小越靠前）"
            value={String(row.sort)}
            onChange={(v) => setRow({ ...row, sort: Number(v) || 100 })}
          />
          <div>
            <div className="text-sm font-semibold text-gray-700 mb-1">是否发布</div>
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={row.isPublished}
                onChange={(e) => setRow({ ...row, isPublished: e.target.checked })}
              />
              公开展示
            </label>
          </div>
        </div>

        <div>
          <div className="text-sm font-semibold text-gray-700 mb-1">内容（Markdown）</div>
          <textarea
            className="w-full min-h-[340px] rounded-xl border border-gray-200 p-3 text-sm outline-none focus:ring-2 focus:ring-yellow-200"
            value={row.contentMd || ""}
            onChange={(e) => setRow({ ...row, contentMd: e.target.value })}
            placeholder={"# 适用场景\n...\n\n# 流程\n...\n\n# FAQ\nQ: ...\nA: ..."}
          />
          <div className="mt-2 text-xs text-gray-500">
            插图：点&quot;上传内容图片（插入 MD）&quot;，会自动把 `![](url)` 追加到末尾。
          </div>
        </div>

        {/* 图库管理 */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-semibold text-gray-700">项目图库</div>
            <label className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer">
              上传图库图片
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []);
                  if (files.length === 0) return;

                  const currentGallery = row.galleryJson || [];
                  const currentThumbs = row.galleryThumbJson || [];
                  const newUrls: string[] = [];
                  const newThumbs: Array<{ original: string; thumbnail: string }> = [];

                  for (const file of files) {
                    const res = await upload(file, "gallery");
                    if (!res || !res.url) continue;
                    newUrls.push(res.url);
                    if (res.thumbUrl) {
                      newThumbs.push({ original: res.url, thumbnail: res.thumbUrl });
                    }
                  }

                  if (newUrls.length > 0) {
                    setRow({
                      ...row,
                      galleryJson: [...currentGallery, ...newUrls],
                      galleryThumbJson: [...currentThumbs, ...newThumbs],
                    });
                  }
                  e.target.value = "";
                }}
              />
            </label>
          </div>

          {row.galleryJson && row.galleryJson.length > 0 ? (
            <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {row.galleryJson.map((imgUrl, index) => (
                <div key={index} className="relative group">
                  <div className="aspect-square rounded-lg border border-gray-200 overflow-hidden bg-gray-50">
                    <Image
                      src={imgUrl}
                      alt={`图库图片 ${index + 1}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      width={200}
                      height={200}
                    />
                  </div>
                  <button
                    onClick={() => {
                      const newGallery = row.galleryJson?.filter((_, i) => i !== index) || [];
                      const removeUrl = row.galleryJson?.[index] || "";
                      const nextThumbs = (row.galleryThumbJson || []).filter(
                        (t) => t.original !== removeUrl
                      );
                      setRow({ ...row, galleryJson: newGallery, galleryThumbJson: nextThumbs });
                    }}
                    className="absolute top-1 right-1 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 text-xs hover:bg-red-600"
                    title="删除图片"
                  >
                    ×
                  </button>
                  <div className="absolute bottom-1 left-1 bg-black/50 text-white text-xs px-1.5 py-0.5 rounded">
                    {index + 1}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-gray-400 text-sm border-2 border-dashed border-gray-200 rounded-lg">
              暂无图库图片，点击上方按钮上传
            </div>
          )}

          <div className="mt-2 text-xs text-gray-500">
            提示：图库图片会展示在项目详情页的&ldquo;案例图片&rdquo;区域，支持多张图片展示。
          </div>
        </div>
      </div>
    </main>
  );
}

function Input(props: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <div className="text-sm font-semibold text-gray-700 mb-1">{props.label}</div>
      <input
        className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-200"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </div>
  );
}
