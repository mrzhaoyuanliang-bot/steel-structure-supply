// src/app/admin/(auth)/sales-leads/[id]/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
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
  lastActionAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type QuoteTask = {
  id: number;
  leadId: number | null;
  productName: string | null;
  productSpec: string | null;
  status: string | null;
  managerNote: string | null;
  createdAt: string;
};

type QuoteOption = {
  spec?: string | null;
  warehouseName?: string | null;
  priceTax?: number | string | null;
  priceNet?: number | string | null;
  unit?: string | null;
};

type QuoteResult = {
  status?: string | null;
  message?: string | null;
  best?: QuoteOption | null;
  options?: QuoteOption[] | null;
  recommendations?: QuoteOption[] | null;
};

type ActionLog = {
  id: number;
  leadId: number | null;
  actionType: string | null;
  channel: string | null;
  payload: string | null;
  result: string | null;
  createdAt: string;
};

export default function SalesLeadDetailPage() {
  const params = useParams();
  const rawId = (params as { id?: string | string[] })?.id;
  const id = Number(Array.isArray(rawId) ? rawId[0] : rawId);

  const [lead, setLead] = useState<Lead | null>(null);
  const [tasks, setTasks] = useState<QuoteTask[]>([]);
  const [actions, setActions] = useState<ActionLog[]>([]);
  const [saving, setSaving] = useState(false);
  const [quoteResult, setQuoteResult] = useState<QuoteResult | null>(null);
  const [quoting, setQuoting] = useState(false);

  const load = useCallback(async () => {
    const [leadRes, taskRes, actionRes] = await Promise.all([
      fetch(`/api/admin/sales-leads/${id}`, { cache: "no-store" }),
      fetch(`/api/admin/quote-tasks?status=&take=50`, { cache: "no-store" }),
      fetch(`/api/admin/sales-actions?leadId=${id}`, { cache: "no-store" }),
    ]);
    const leadJson = await leadRes.json().catch(() => ({}));
    const taskJson = await taskRes.json().catch(() => ({}));
    const actionJson = await actionRes.json().catch(() => ({}));

    setLead(leadJson?.row || null);
    const t = ((taskJson?.rows || []) as QuoteTask[]).filter((x) => x.leadId === id);
    setTasks(t);
    setActions((actionJson?.rows || []) as ActionLog[]);
  }, [id]);

  useEffect(() => {
    if (Number.isFinite(id)) load();
  }, [id, load]);

  const save = async () => {
    if (!lead) return;
    setSaving(true);
    const res = await fetch(`/api/admin/sales-leads/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(lead),
    });
    const json = await res.json().catch(() => ({}));
    setSaving(false);
    if (!json?.ok) return alert(json?.error || "保存失败");
    setLead(json.row);
    alert("已保存");
  };

  const runQuote = async () => {
    if (!lead) return;
    setQuoting(true);
    setQuoteResult(null);
    try {
      const res = await fetch("/api/admin/sales-quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productName: lead.productName || "",
          productSpec: lead.productSpec || "",
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (json?.ok) setQuoteResult(json.data as QuoteResult);
    } finally {
      setQuoting(false);
    }
  };

  if (!lead) {
    return <div className="text-center py-20 text-gray-400">加载中…</div>;
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">线索详情</h1>
          <p className="text-sm text-gray-500">ID: {lead.id}</p>
        </div>
        <button
          onClick={save}
          disabled={saving}
          className="rounded-xl bg-emerald-600 text-white px-4 py-2 text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
        >
          {saving ? "保存中..." : "保存"}
        </button>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Field
          label="姓名"
          value={lead.name || ""}
          onChange={(v) => setLead({ ...lead, name: v })}
        />
        <Field
          label="手机号"
          value={lead.phone || ""}
          onChange={(v) => setLead({ ...lead, phone: v })}
        />
        <Field
          label="微信"
          value={lead.wechat || ""}
          onChange={(v) => setLead({ ...lead, wechat: v })}
        />
        <Field
          label="产品名"
          value={lead.productName || ""}
          onChange={(v) => setLead({ ...lead, productName: v })}
        />
        <Field
          label="规格"
          value={lead.productSpec || ""}
          onChange={(v) => setLead({ ...lead, productSpec: v })}
        />
        <Field
          label="意向分"
          value={String(lead.intentScore || 0)}
          onChange={(v) => setLead({ ...lead, intentScore: Number(v) || 0 })}
        />
        <SelectField
          label="状态"
          value={lead.status || "new"}
          onChange={(v) => setLead({ ...lead, status: v })}
          options={[
            { value: "new", label: "新线索" },
            { value: "contacted", label: "已联系" },
            { value: "quoted", label: "已报价" },
            { value: "pending_manager", label: "经理报价中" },
            { value: "closed", label: "已完成" },
          ]}
        />
        <div className="text-xs text-gray-400 mt-6">
          创建时间：{formatDateTimeInShanghai(lead.createdAt)} · 更新时间：
          {formatDateTimeInShanghai(lead.updatedAt)}
        </div>
      </div>

      <section className="bg-white rounded-2xl border border-gray-200 p-4">
        <h2 className="text-lg font-semibold text-gray-800 mb-3">经理报价任务</h2>
        {tasks.length === 0 ? (
          <div className="text-sm text-gray-400">暂无报价任务</div>
        ) : (
          <div className="space-y-2 text-sm">
            {tasks.map((t) => (
              <div key={t.id} className="border rounded-xl p-3">
                <div>
                  产品：{t.productName || "—"} {t.productSpec || ""}
                </div>
                <div className="text-xs text-gray-500">
                  状态：{t.status} · 创建：{formatDateTimeInShanghai(t.createdAt)}
                </div>
                {t.managerNote ? (
                  <div className="mt-1 text-gray-700">备注：{t.managerNote}</div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="bg-white rounded-2xl border border-gray-200 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold text-gray-800">报价引擎测试</h2>
          <button
            onClick={runQuote}
            className="rounded-xl bg-emerald-600 text-white px-4 py-2 text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
            disabled={quoting}
          >
            {quoting ? "计算中..." : "生成报价"}
          </button>
        </div>
        {quoteResult ? (
          <div className="text-sm space-y-2">
            <div>状态：{quoteResult.status}</div>
            <div>提示：{quoteResult.message}</div>
            {quoteResult.best ? (
              <div className="border rounded-xl p-3">
                <div>
                  最优价：含税 {quoteResult.best.priceTax} / 不含税{" "}
                  {quoteResult.best.priceNet ?? "-"}（{quoteResult.best.unit}）
                </div>
                <div className="text-xs text-gray-500">
                  规格 {quoteResult.best.spec} · 厂库 {quoteResult.best.warehouseName || "—"}
                </div>
              </div>
            ) : null}
            {Array.isArray(quoteResult.options) && quoteResult.options.length > 0 ? (
              <div className="grid md:grid-cols-2 gap-2">
                {quoteResult.options.map((o, idx) => (
                  <div key={idx} className="border rounded-xl p-2 text-xs">
                    <div>
                      {o.spec} · {o.warehouseName || "—"}
                    </div>
                    <div>
                      含税 {o.priceTax} / 不含税 {o.priceNet ?? "-"}（{o.unit}）
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
            {Array.isArray(quoteResult.recommendations) &&
            quoteResult.recommendations.length > 0 ? (
              <div className="grid md:grid-cols-2 gap-2">
                {quoteResult.recommendations.map((o, idx) => (
                  <div key={idx} className="border rounded-xl p-2 text-xs">
                    <div>
                      推荐 {o.spec} · {o.warehouseName || "—"}
                    </div>
                    <div>
                      含税 {o.priceTax} / 不含税 {o.priceNet ?? "-"}（{o.unit}）
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="text-sm text-gray-400">点击“生成报价”查看输出</div>
        )}
      </section>

      <section className="bg-white rounded-2xl border border-gray-200 p-4">
        <h2 className="text-lg font-semibold text-gray-800 mb-3">自动动作日志</h2>
        {actions.length === 0 ? (
          <div className="text-sm text-gray-400">暂无动作日志</div>
        ) : (
          <div className="space-y-2 text-sm">
            {actions.map((a) => (
              <div key={a.id} className="border rounded-xl p-3">
                <div>
                  动作：{a.actionType || "—"} · 渠道：{a.channel || "—"}
                </div>
                <div className="text-xs text-gray-500">
                  时间：{formatDateTimeInShanghai(a.createdAt)}
                </div>
                {a.result ? <div className="mt-1">结果：{a.result}</div> : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function Field({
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
      <div className="text-sm font-semibold text-gray-700 mb-1">{label}</div>
      <input
        className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-200"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function SelectField({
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
      <div className="text-sm font-semibold text-gray-700 mb-1">{label}</div>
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
