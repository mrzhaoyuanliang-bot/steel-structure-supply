// src/app/admin/(auth)/sales-leads/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { formatDateTimeInShanghai } from "@/lib/date";

type Lead = {
  id: number;
  source: string | null;
  name: string | null;
  phone: string | null;
  wechat: string | null;
  productName: string | null;
  productSpec: string | null;
  intentScore: number;
  status: string | null;
  createdAt: string;
};

export default function SalesLeadsPage() {
  const [rows, setRows] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: "",
    phone: "",
    wechat: "",
    productName: "",
    productSpec: "",
    intentScore: 0,
    status: "new",
  });

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (status) params.set("status", status);
    const res = await fetch(`/api/admin/sales-leads?${params.toString()}`, {
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    setRows((data?.rows || []) as Lead[]);
    setLoading(false);
  }, [q, status]);

  useEffect(() => {
    load();
  }, [load]);

  const statusLabel = (s?: string | null) => {
    if (s === "quoted") return "已报价";
    if (s === "pending_manager") return "经理报价中";
    if (s === "contacted") return "已联系";
    if (s === "closed") return "已完成";
    return "新线索";
  };

  const badgeClass = (s?: string | null) => {
    if (s === "quoted") return "bg-emerald-100 text-emerald-700";
    if (s === "pending_manager") return "bg-amber-100 text-amber-700";
    if (s === "contacted") return "bg-blue-100 text-blue-700";
    if (s === "closed") return "bg-gray-100 text-gray-600";
    return "bg-indigo-100 text-indigo-700";
  };

  const hasRows = rows.length > 0;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">智能销售员工 · 线索池</h1>
          <p className="text-sm text-gray-500">自动收集线索，支持快速报价与经理任务</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCreate(true)}
            className="rounded-xl bg-emerald-600 text-white px-4 py-2 text-sm font-semibold hover:bg-emerald-700"
          >
            新建线索
          </button>
          <button
            onClick={load}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            刷新
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 md:grid-cols-[1fr_200px_120px] gap-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="搜索手机号 / 姓名 / 产品"
          className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-200"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-200"
        >
          <option value="">全部状态</option>
          <option value="new">新线索</option>
          <option value="contacted">已联系</option>
          <option value="quoted">已报价</option>
          <option value="pending_manager">经理报价中</option>
          <option value="closed">已完成</option>
        </select>
        <button
          onClick={load}
          className="rounded-xl bg-emerald-600 text-white px-4 py-2 text-sm font-semibold hover:bg-emerald-700"
        >
          查询
        </button>
      </div>

      <div className="mt-4 rounded-2xl border border-gray-200 bg-white overflow-hidden">
        <div className="px-4 py-3 bg-gray-50 border-b text-sm font-semibold text-gray-700">
          {loading ? "加载中…" : `共 ${rows.length} 条`}
        </div>

        {!hasRows && !loading && (
          <div className="py-10 text-center text-gray-400 text-sm">暂无线索</div>
        )}

        {hasRows && (
          <div className="divide-y">
            {rows.map((r) => (
              <Link
                key={r.id}
                href={`/admin/sales-leads/${r.id}`}
                className="block px-4 py-4 hover:bg-emerald-50/40 transition"
              >
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-base font-extrabold text-gray-900 truncate">
                      {r.productName || "未指定产品"}
                      {r.productSpec ? ` · ${r.productSpec}` : ""}
                    </div>
                    <div className="mt-1 text-xs text-gray-500">
                      {r.phone || "无手机号"} · {r.name || "无姓名"} · {r.source || "未知来源"}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className={`px-2 py-1 rounded-full ${badgeClass(r.status)}`}>
                      {statusLabel(r.status)}
                    </span>
                    <span className="text-gray-400">意向 {r.intentScore}</span>
                    <span className="text-gray-400">
                      {formatDateTimeInShanghai(r.createdAt)}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center px-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-800">新建线索</h2>
              <button
                onClick={() => setShowCreate(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Input
                label="姓名"
                value={createForm.name}
                onChange={(v) => setCreateForm({ ...createForm, name: v })}
              />
              <Input
                label="手机号"
                value={createForm.phone}
                onChange={(v) => setCreateForm({ ...createForm, phone: v })}
              />
              <Input
                label="微信"
                value={createForm.wechat}
                onChange={(v) => setCreateForm({ ...createForm, wechat: v })}
              />
              <Input
                label="产品名"
                value={createForm.productName}
                onChange={(v) => setCreateForm({ ...createForm, productName: v })}
              />
              <Input
                label="规格"
                value={createForm.productSpec}
                onChange={(v) => setCreateForm({ ...createForm, productSpec: v })}
              />
              <Input
                label="意向分"
                value={String(createForm.intentScore)}
                onChange={(v) =>
                  setCreateForm({ ...createForm, intentScore: Number(v) || 0 })
                }
              />
              <SelectInput
                label="状态"
                value={createForm.status}
                onChange={(v) => setCreateForm({ ...createForm, status: v })}
                options={[
                  { value: "new", label: "新线索" },
                  { value: "contacted", label: "已联系" },
                  { value: "quoted", label: "已报价" },
                  { value: "pending_manager", label: "经理报价中" },
                  { value: "closed", label: "已完成" },
                ]}
              />
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50"
              >
                取消
              </button>
              <button
                disabled={creating}
                onClick={async () => {
                  setCreating(true);
                  const res = await fetch("/api/admin/sales-leads", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(createForm),
                  });
                  const json = await res.json().catch(() => ({}));
                  setCreating(false);
                  if (!json?.ok) return alert(json?.error || "创建失败");
                  setShowCreate(false);
                  setCreateForm({
                    name: "",
                    phone: "",
                    wechat: "",
                    productName: "",
                    productSpec: "",
                    intentScore: 0,
                    status: "new",
                  });
                  load();
                }}
                className="rounded-xl bg-emerald-600 text-white px-4 py-2 text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                {creating ? "创建中..." : "创建"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Input({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <div className="text-xs font-semibold text-gray-600 mb-1">{label}</div>
      <input
        className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-200"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function SelectInput({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div>
      <div className="text-xs font-semibold text-gray-600 mb-1">{label}</div>
      <select
        className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-200"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
