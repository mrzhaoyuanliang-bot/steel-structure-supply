// src/app/admin/projects/new/page.tsx
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AdminProjectNewPage() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    code: "",
    title: "",
    summary: "",
    heroImage: "",
    contentMd: "",
    sort: 100,
    isPublished: true,
  });

  const submit = async () => {
    setSaving(true);
    const r = await fetch("/api/admin/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const d = await r.json().catch(() => ({}));
    setSaving(false);

    if (!d?.ok) return alert(d?.error || "创建失败");
    router.push(`/admin/projects/${d.row.id}`);
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-extrabold text-gray-900">新建项目</h1>

      <div className="mt-4 space-y-3 rounded-2xl border border-gray-200 bg-white p-5">
        <Input
          label="code（唯一）"
          value={form.code}
          onChange={(v) => setForm({ ...form, code: v })}
        />
        <Input label="标题" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
        <Input
          label="一句话简介"
          value={form.summary}
          onChange={(v) => setForm({ ...form, summary: v })}
        />
        <Input
          label="封面图 URL（可先空）"
          value={form.heroImage}
          onChange={(v) => setForm({ ...form, heroImage: v })}
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="sort（越小越靠前）"
            value={String(form.sort)}
            onChange={(v) => setForm({ ...form, sort: Number(v) || 100 })}
          />
          <div>
            <div className="text-sm font-semibold text-gray-700 mb-1">是否发布</div>
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
              />
              公开展示
            </label>
          </div>
        </div>

        <div>
          <div className="text-sm font-semibold text-gray-700 mb-1">内容（Markdown）</div>
          <textarea
            className="w-full min-h-[220px] rounded-xl border border-gray-200 p-3 text-sm outline-none focus:ring-2 focus:ring-yellow-200"
            value={form.contentMd}
            onChange={(e) => setForm({ ...form, contentMd: e.target.value })}
            placeholder={"# 流程\n- 第一步...\n\n# FAQ\nQ: ...\nA: ..."}
          />
        </div>

        <button
          onClick={submit}
          disabled={saving}
          className="w-full rounded-xl bg-gray-900 text-white px-4 py-3 text-sm font-semibold hover:bg-gray-800 disabled:opacity-50"
        >
          {saving ? "保存中…" : "创建并进入编辑"}
        </button>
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
