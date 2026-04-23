"use client";

// src/components/admin/DqzSourceManager.tsx
import { useEffect, useState } from "react";
import {
  Plus,
  Save,
  Trash2,
  RefreshCw,
  Play,
  PencilLine,
  MapPin,
  ChevronUp,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { getProductSelectGroups, PRODUCT_CATALOG } from "@/lib/productCatalog";
import MapPicker from "@/components/common/MapPicker";

type SourceItem = {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  sortOrder: number;
  productTypeHint?: string | null;
  productTypes?: string[];
  factoryId?: string | null;
  factoryName?: string | null;
  warehouseName?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  taxRate?: number | null;
  profitWithTax?: number | null;
  profitWithoutTax?: number | null;
  isTaxIncluded?: boolean;
  notes?: string | null;
  updatedAt?: string;
};

type FormState = {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  sortOrder: string;
  productTypes: string[];
  factoryId: string;
  factoryName: string;
  warehouseName: string;
  latitude: string;
  longitude: string;
  taxRate: string;
  profitWithTax: string;
  profitWithoutTax: string;
  isTaxIncluded: boolean;
  notes: string;
};

const emptyForm: FormState = {
  id: "",
  name: "",
  url: "",
  enabled: true,
  sortOrder: "0",
  productTypes: [],
  factoryId: "",
  factoryName: "",
  warehouseName: "",
  latitude: "",
  longitude: "",
  taxRate: "0.08",
  profitWithTax: "60",
  profitWithoutTax: "40",
  isTaxIncluded: true,
  notes: "",
};

const PRODUCT_TYPE_HINT_GROUPS = getProductSelectGroups(
  PRODUCT_CATALOG.filter((item) => item.category !== "项目" && !item.isProject)
);
const PRODUCT_TYPE_LABEL_MAP = new Map(
  PRODUCT_TYPE_HINT_GROUPS.flatMap((group) =>
    group.list.map((item) => [item.code, item.label] as const)
  )
);

export default function DqzSourceManager() {
  const [list, setList] = useState<SourceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [showMap, setShowMap] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);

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
        productTypes: form.productTypes,
        factoryId: form.factoryId.trim() || null,
        factoryName: form.factoryName.trim() || null,
        warehouseName: form.warehouseName.trim() || null,
        latitude: form.latitude.trim() ? Number(form.latitude) : null,
        longitude: form.longitude.trim() ? Number(form.longitude) : null,
        taxRate: form.taxRate.trim() ? Number(form.taxRate) : null,
        profitWithTax: form.profitWithTax.trim() ? Number(form.profitWithTax) : null,
        profitWithoutTax: form.profitWithoutTax.trim() ? Number(form.profitWithoutTax) : null,
        isTaxIncluded: form.isTaxIncluded,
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
      setEditorOpen(false);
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
      productTypes:
        item.productTypes && item.productTypes.length
          ? item.productTypes
          : item.productTypeHint
            ? [item.productTypeHint]
            : [],
      factoryId: item.factoryId || "",
      factoryName: item.factoryName || "",
      warehouseName: item.warehouseName || "",
      latitude: item.latitude != null ? String(item.latitude) : "",
      longitude: item.longitude != null ? String(item.longitude) : "",
      taxRate: item.taxRate != null ? String(item.taxRate) : "0.08",
      profitWithTax: item.profitWithTax != null ? String(item.profitWithTax) : "60",
      profitWithoutTax: item.profitWithoutTax != null ? String(item.profitWithoutTax) : "40",
      isTaxIncluded: item.isTaxIncluded !== false,
      notes: item.notes || "",
    });
    setEditorOpen(true);
  }

  function handleCreate() {
    setForm(emptyForm);
    setEditorOpen(true);
  }

  function handleCollapseEditor() {
    setForm(emptyForm);
    setEditorOpen(false);
  }

  function toggleProductType(productType: string) {
    setForm((prev) => ({
      ...prev,
      productTypes: prev.productTypes.includes(productType)
        ? prev.productTypes.filter((item) => item !== productType)
        : [...prev.productTypes, productType],
    }));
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
    if (!item.url) return toast.error("URL 为空");
    const opened = window.open(item.url, "_blank", "noopener,noreferrer");
    if (opened) {
      toast.success("已打开 dqz 页面，请下拉加载完成后手动点击插件入库");
      return;
    }
    toast.error("页面打开失败，请检查浏览器弹窗拦截设置");
  }

  return (
    <>
      <MapPicker
        visible={showMap}
        onClose={() => setShowMap(false)}
        onSelect={(lat, lng) => {
          setField("latitude", String(lat));
          setField("longitude", String(lng));
        }}
        onAddressChange={(addr) => {
          if (!form.warehouseName.trim()) {
            setField("warehouseName", addr);
          }
        }}
      />

      <div className="flex h-full flex-col rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-gray-800">dqz 采集源配置</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCreate}
              className="text-xs px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              新增采集源
            </button>
            <button
              onClick={() => void fetchList()}
              className="text-xs text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg border border-blue-100 transition-colors flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" /> 刷新
            </button>
          </div>
        </div>

        <div className="space-y-2 overflow-auto max-h-[520px] xl:max-h-[580px]">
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
                    className="inline-flex items-center justify-center gap-1.5 h-8 min-w-[58px] px-2.5 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold whitespace-nowrap transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    执行
                  </button>
                  <button
                    onClick={() => handleEdit(item)}
                    className="inline-flex items-center justify-center gap-1.5 h-8 min-w-[58px] px-2.5 rounded-md border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold whitespace-nowrap transition-colors"
                  >
                    <PencilLine className="w-3.5 h-3.5" />
                    编辑
                  </button>
                  <button
                    onClick={() => void handleDelete(item)}
                    className="inline-flex items-center justify-center h-8 min-w-[32px] px-2 rounded-md border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="mt-1 text-[11px] text-gray-500">
                状态：{item.enabled ? "启用" : "停用"} ｜ 排序：{item.sortOrder}
                {item.productTypes?.length || item.productTypeHint
                  ? ` ｜ 品类：${(item.productTypes?.length
                      ? item.productTypes
                      : item.productTypeHint
                        ? [item.productTypeHint]
                        : []
                    )
                      .map((productType) => PRODUCT_TYPE_LABEL_MAP.get(productType) || productType)
                      .join("、")}`
                  : ""}
                {item.factoryName ? ` ｜ 厂家：${item.factoryName}` : ""}
              </div>
              <div className="mt-1 text-[11px] text-gray-500">
                默认参数： 仓库 {item.warehouseName || "未设"} ｜ 坐标{" "}
                {item.latitude != null && item.longitude != null
                  ? `${item.latitude}, ${item.longitude}`
                  : "未设"}{" "}
                ｜ 税点 {item.taxRate ?? "未设"} ｜ 含税利润 {item.profitWithTax ?? "未设"} ｜
                不含税利润 {item.profitWithoutTax ?? "未设"} ｜ 进价
                {item.isTaxIncluded === false ? "未含税" : "已含税"}
              </div>
            </div>
          ))}
        </div>
      </div>

      {editorOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/30 px-4 py-6 backdrop-blur-[1px]">
          <div className="w-full max-w-3xl rounded-2xl border border-emerald-100 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
              <div>
                <div className="text-sm font-semibold text-gray-800">
                  {form.id ? "编辑采集源" : "新增采集源"}
                </div>
                <div className="text-xs text-gray-500">
                  保存后该采集源默认参数会用于草稿审核自动回填。
                </div>
              </div>
              <button
                type="button"
                onClick={handleCollapseEditor}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 hover:bg-gray-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[75vh] overflow-auto px-5 py-4">
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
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
                  placeholder="厂家名（草稿/矩阵中显示的厂家，如：宝升）"
                  value={form.factoryName}
                  onChange={(e) => setField("factoryName", e.target.value)}
                />
                <input
                  className="h-9 border rounded-lg px-3 text-xs"
                  placeholder="仓库名（可空）"
                  value={form.warehouseName}
                  onChange={(e) => setField("warehouseName", e.target.value)}
                />
                <div className="flex gap-2 md:col-span-2">
                  <input
                    className="h-9 flex-1 border rounded-lg px-3 text-xs"
                    placeholder="纬度（默认参数）"
                    value={form.latitude}
                    onChange={(e) => setField("latitude", e.target.value)}
                  />
                  <input
                    className="h-9 flex-1 border rounded-lg px-3 text-xs"
                    placeholder="经度（默认参数）"
                    value={form.longitude}
                    onChange={(e) => setField("longitude", e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowMap(true)}
                    className="whitespace-nowrap rounded-lg border border-purple-100 bg-purple-50 px-3 text-xs font-medium text-purple-600 hover:bg-purple-100"
                  >
                    <MapPin className="mr-1 inline h-3.5 w-3.5" />
                    选点
                  </button>
                </div>
                <input
                  className="h-9 border rounded-lg px-3 text-xs"
                  placeholder="税点（如 0.08）"
                  value={form.taxRate}
                  onChange={(e) => setField("taxRate", e.target.value)}
                />
                <input
                  className="h-9 border rounded-lg px-3 text-xs"
                  placeholder="含税利润"
                  value={form.profitWithTax}
                  onChange={(e) => setField("profitWithTax", e.target.value)}
                />
                <input
                  className="h-9 border rounded-lg px-3 text-xs"
                  placeholder="不含税利润"
                  value={form.profitWithoutTax}
                  onChange={(e) => setField("profitWithoutTax", e.target.value)}
                />
                <div className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs md:col-span-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-medium text-gray-700">适用品类（可多选）</div>
                    <button
                      type="button"
                      onClick={() => setField("productTypes", [])}
                      className="text-[11px] text-gray-500 hover:text-gray-700"
                    >
                      不限制品类
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {form.productTypes.length ? (
                      form.productTypes.map((productType) => (
                        <span
                          key={productType}
                          className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700"
                        >
                          {PRODUCT_TYPE_LABEL_MAP.get(productType) || productType}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-gray-400">
                        未限制，匹配该页面所有识别出的品类
                      </span>
                    )}
                  </div>
                  <div className="mt-3 max-h-52 overflow-auto rounded-lg border border-gray-100 bg-gray-50 p-2">
                    <div className="space-y-2">
                      {PRODUCT_TYPE_HINT_GROUPS.map((group) => (
                        <div key={group.group}>
                          <div className="mb-1 text-[11px] font-medium text-gray-500">
                            {group.group}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {group.list.map((item) => {
                              const checked = form.productTypes.includes(item.code);
                              return (
                                <label
                                  key={item.code}
                                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-1 text-[11px] transition-colors ${
                                    checked
                                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                      : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    className="hidden"
                                    checked={checked}
                                    onChange={() => toggleProductType(item.code)}
                                  />
                                  {item.label}
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <label className="text-xs text-gray-600 flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={form.enabled}
                    onChange={(e) => setField("enabled", e.target.checked)}
                  />
                  启用
                </label>
                <label className="text-xs text-gray-600 flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={form.isTaxIncluded}
                    onChange={(e) => setField("isTaxIncluded", e.target.checked)}
                  />
                  进价已含税
                </label>
                <input
                  className="h-9 border rounded-lg px-3 text-xs flex-1"
                  placeholder="备注（可空）"
                  value={form.notes}
                  onChange={(e) => setField("notes", e.target.value)}
                />
              </div>
            </div>

            <div className="flex gap-2 border-t border-gray-100 px-5 py-4">
              <button
                onClick={() => void handleSave()}
                disabled={saving}
                className="text-xs px-3 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 flex items-center gap-1"
              >
                <Save className="w-3.5 h-3.5" /> {form.id ? "更新采集源" : "保存采集源"}
              </button>
              <button
                onClick={() => setForm(emptyForm)}
                className="text-xs px-3 py-2 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> 重置表单
              </button>
              <button
                onClick={handleCollapseEditor}
                className="text-xs px-3 py-2 rounded-lg bg-white text-gray-600 hover:bg-gray-50 border border-gray-200 flex items-center gap-1"
              >
                <ChevronUp className="w-3.5 h-3.5" /> 取消
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
