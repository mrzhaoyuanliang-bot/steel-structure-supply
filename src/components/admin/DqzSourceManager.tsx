"use client";

import { useEffect, useState } from "react";
import { Plus, Save, Trash2, RefreshCw } from "lucide-react";
import { toast } from "react-hot-toast";

type SourceItem = {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  sortOrder: number;
  productTypeHint?: string | null;
  factoryId?: string | null;
  factoryName?: string | null;
  warehouseName?: string | null;
  notes?: string | null;
  updatedAt?: string;
};

type FormState = {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  sortOrder: string;
  productTypeHint: string;
  factoryId: string;
  factoryName: string;
  warehouseName: string;
  notes: string;
};

const emptyForm: FormState = {
  id: "",
  name: "",
  url: "",
  enabled: true,
  sortOrder: "0",
  productTypeHint: "",
  factoryId: "",
  factoryName: "",
  warehouseName: "",
  notes: "",
};

export default function DqzSourceManager() {
  const [list, setList] = useState<SourceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);

  async function fetchList() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/dqz-source", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.msg || `加载失败(${res.status})`);
      }
      setList(Array.isArray(data.list) ? data.list : []);
    } catch (err) {
      toast.error(`加载采集源失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchList();
  }, []);

  function setField<K extends keyof FormState>(key: K, val: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: val }));
  }

  async function handleSave() {
    if (!form.name.trim()) return toast.error("请填写来源名称");
    if (!form.url.trim()) return toast.error("请填写 dqz 页面 URL");

    setSaving(true);
    try {
      const payload = {
        id: form.id || undefined,
        name: form.name.trim(),
        url: form.url.trim(),
        enabled: form.enabled,
        sortOrder: Number(form.sortOrder || 0),
        productTypeHint: form.productTypeHint.trim() || null,
        factoryId: form.factoryId.trim() || null,
        factoryName: form.factoryName.trim() || null,
        warehouseName: form.warehouseName.trim() || null,
        notes: form.notes.trim() || null,
      };

      const res = await fetch("/api/admin/dqz-source", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.msg || `保存失败(${res.status})`);
      }

      toast.success(form.id ? "采集源已更新" : "采集源已新增");
      setForm(emptyForm);
      await fetchList();
    } catch (err) {
      toast.error(`保存失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(item: SourceItem) {
    setForm({
      id: item.id,
      name: item.name || "",
      url: item.url || "",
      enabled: item.enabled !== false,
      sortOrder: String(item.sortOrder ?? 0),
      productTypeHint: item.productTypeHint || "",
      factoryId: item.factoryId || "",
      factoryName: item.factoryName || "",
      warehouseName: item.warehouseName || "",
      notes: item.notes || "",
    });
  }

  function buildExecUrl(rawUrl: string) {
    try {
      const u = new URL(rawUrl);
      u.searchParams.set("GXT_AUTO_IMPORT", "1");
      u.searchParams.set("GXT_API_BASE", window.location.origin);
      return u.toString();
    } catch {
      return rawUrl;
    }
  }

  async function handleDelete(item: SourceItem) {
    if (!confirm(`确定删除采集源【${item.name}】吗？`)) return;
    try {
      const res = await fetch(`/api/admin/dqz-source?id=${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.msg || `删除失败(${res.status})`);
      }
      toast.success("已删除");
      await fetchList();
    } catch (err) {
      toast.error(`删除失败：${err instanceof Error ? err.message : String(err)}`);
    }
  }

  function handleRunOne(item: SourceItem) {
    if (!item.url) return;
    window.open(buildExecUrl(item.url), "_blank", "noopener,noreferrer");
    toast.success("已打开并自动采集（若未登录 dqz 会失败）");
  }

  function handleRunBatch() {
    const enabled = list.filter((x) => x.enabled !== false);
    if (!enabled.length) {
      toast.error("没有可执行的启用采集源");
      return;
    }

    // 浏览器会限制大量弹窗，最多先开 3 个，避免被拦截
    const targets = enabled.slice(0, 3);
    targets.forEach((x) => {
      if (x.url) window.open(buildExecUrl(x.url), "_blank", "noopener,noreferrer");
    });

    if (enabled.length > 3) {
      toast("已打开前 3 个采集页（浏览器限制弹窗），其余请手动点执行");
      return;
    }
    toast.success(`已打开 ${targets.length} 个采集页`);
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold text-gray-800">dqz 采集源配置</h3>
        <div className="flex items-center gap-2">
          <button
            onClick={handleRunBatch}
            className="text-xs text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg border border-emerald-100 transition-colors"
          >
            批量执行
          </button>
          <button
            onClick={() => void fetchList()}
            className="text-xs text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg border border-blue-100 transition-colors flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" /> 刷新
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-3">
        <input
          className="h-9 border rounded-lg px-3 text-xs"
          placeholder="来源名称（如：搜索统计-宝升）"
          value={form.name}
          onChange={(e) => setField("name", e.target.value)}
        />
        <input
          className="h-9 border rounded-lg px-3 text-xs"
          placeholder="URL（ProducerDetail.jsp?...）"
          value={form.url}
          onChange={(e) => setField("url", e.target.value)}
        />
        <input
          className="h-9 border rounded-lg px-3 text-xs"
          placeholder="排序（越小越靠前）"
          value={form.sortOrder}
          onChange={(e) => setField("sortOrder", e.target.value)}
        />
        <input
          className="h-9 border rounded-lg px-3 text-xs"
          placeholder="工厂ID（可空）"
          value={form.factoryId}
          onChange={(e) => setField("factoryId", e.target.value)}
        />
        <input
          className="h-9 border rounded-lg px-3 text-xs"
          placeholder="厂家名（可空，留空自动识别）"
          value={form.factoryName}
          onChange={(e) => setField("factoryName", e.target.value)}
        />
        <input
          className="h-9 border rounded-lg px-3 text-xs"
          placeholder="仓库名（可空）"
          value={form.warehouseName}
          onChange={(e) => setField("warehouseName", e.target.value)}
        />
      </div>

      <div className="flex items-center gap-2 mb-3">
        <label className="text-xs text-gray-600 flex items-center gap-1">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => setField("enabled", e.target.checked)}
          />
          启用
        </label>
        <input
          className="h-9 border rounded-lg px-3 text-xs flex-1"
          placeholder="备注（可空）"
          value={form.notes}
          onChange={(e) => setField("notes", e.target.value)}
        />
      </div>

      <div className="flex gap-2 mb-4">
        <button
          onClick={() => void handleSave()}
          disabled={saving}
          className="text-xs px-3 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 flex items-center gap-1"
        >
          <Save className="w-3.5 h-3.5" /> {form.id ? "更新采集源" : "新增采集源"}
        </button>
        <button
          onClick={() => setForm(emptyForm)}
          className="text-xs px-3 py-2 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" /> 清空表单
        </button>
      </div>

      <div className="space-y-2 max-h-[320px] overflow-auto">
        {loading && <div className="text-xs text-gray-400">加载中...</div>}
        {!loading && list.length === 0 && <div className="text-xs text-gray-400">暂无采集源</div>}

        {list.map((item) => (
          <div key={item.id} className="border rounded-lg p-3 bg-gray-50">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-gray-800 truncate">{item.name}</div>
                <div className="text-[11px] text-gray-500 truncate">{item.url}</div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => handleRunOne(item)}
                  className="text-xs px-2 py-1 rounded border text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                >
                  执行
                </button>
                <button
                  onClick={() => handleEdit(item)}
                  className="text-xs px-2 py-1 rounded border text-blue-600 border-blue-200 hover:bg-blue-50"
                >
                  编辑
                </button>
                <button
                  onClick={() => void handleDelete(item)}
                  className="text-xs px-2 py-1 rounded border text-red-600 border-red-200 hover:bg-red-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="mt-1 text-[11px] text-gray-500">
              状态：{item.enabled ? "启用" : "停用"} ｜ 排序：{item.sortOrder}
              {item.factoryName ? ` ｜ 厂家：${item.factoryName}` : ""}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
