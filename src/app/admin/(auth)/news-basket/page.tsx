// src/app/admin/(auth)/news-basket/page.tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { PlusCircle, RefreshCw, WandSparkles } from "lucide-react";
import toast from "react-hot-toast";
import { formatDateTimeInShanghai } from "@/lib/date";
import { BASE_PRICE_PRODUCTS, getCatalogItem } from "@/lib/productCatalog";
import { normalizeSpecText } from "@/lib/news-basket";

type BasketItem = {
  id: number;
  productType: string;
  specText: string;
  warehouseName: string;
  sourceKey: string;
  sourceName: string;
  note: string;
  enabled: boolean;
  useForNews: boolean;
  useForMarket: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

type SourceOption = {
  sourceKey: string;
  sourceName: string;
};

type SpecWarehouseOption = {
  specText: string;
  thickness?: string;
  warehouseName: string;
};

type DryRunItem = {
  id: number;
  productType: string;
  specText: string;
  warehouseName: string;
  sourceKey: string;
  sourceName: string | null;
  sortOrder: number;
  status: "ok" | "missing_today_price";
  price: number | null;
  delta: number;
  line: string;
};

type FormState = {
  id?: number;
  productType: string;
  specText: string;
  thickness: string;
  warehouseName: string;
  sourceKey: string;
  sourceName: string;
  note: string;
  enabled: boolean;
  useForNews: boolean;
  useForMarket: boolean;
  sortOrder: string;
};

const PRODUCT_TYPE_OPTIONS = (BASE_PRICE_PRODUCTS || []).map((x) => ({
  code: String(x.code || ""),
  label: String(x.label || x.code || ""),
}));

const EMPTY_FORM: FormState = {
  productType: PRODUCT_TYPE_OPTIONS[0]?.code || "",
  specText: "",
  thickness: "",
  warehouseName: "",
  sourceKey: "",
  sourceName: "",
  note: "",
  enabled: true,
  useForNews: true,
  useForMarket: false,
  sortOrder: "0",
};

function toNum(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function isModelThicknessProduct(productType: string) {
  return getCatalogItem(productType)?.parseStrategy === "MODEL_THICKNESS";
}

function splitSpecAndThickness(specText: string, productType: string, thicknessRaw?: string) {
  const normalized = normalizeSpecText(specText);
  const rowThickness = normalizeSpecText(thicknessRaw || "");
  if (!normalized) return { spec: "", thickness: rowThickness };

  if (isModelThicknessProduct(productType)) {
    const parts = normalized.split("×").filter(Boolean);
    if (rowThickness) {
      const suffix = `×${rowThickness}`;
      if (normalized.endsWith(suffix)) {
        const model = normalized.slice(0, normalized.length - suffix.length);
        return { spec: model || normalized, thickness: rowThickness };
      }
      return { spec: normalized, thickness: rowThickness };
    }
    if (parts.length >= 4) {
      return { spec: parts.slice(0, -1).join("×"), thickness: parts[parts.length - 1] };
    }
    return { spec: normalized, thickness: "" };
  }

  const parts = normalized.split("×").filter(Boolean);
  if (parts.length >= 2) {
    return { spec: parts[0], thickness: rowThickness || parts.slice(1).join("×") };
  }
  return { spec: normalized, thickness: rowThickness };
}

function buildSpecText(spec: string, thickness: string, productType: string) {
  const left = String(spec || "").trim();
  const right = String(thickness || "")
    .replace(/[＊*xX]/g, "×")
    .trim();
  const cleanRight = right.split("×").filter(Boolean).join("×");
  if (isModelThicknessProduct(productType)) {
    const model = normalizeSpecText(left);
    return cleanRight ? `${model}×${cleanRight}` : model;
  }
  return cleanRight ? `${left}×${cleanRight}` : left;
}

export default function NewsBasketPage() {
  const [items, setItems] = useState<BasketItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  const [productType, setProductType] = useState("");
  const [enabled, setEnabled] = useState("all");
  const [usage, setUsage] = useState("all");
  const [q, setQ] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [sourceOptions, setSourceOptions] = useState<SourceOption[]>([]);
  const [sourceLoading, setSourceLoading] = useState(false);
  const [specWarehouseOptions, setSpecWarehouseOptions] = useState<SpecWarehouseOption[]>([]);
  const [specWarehouseLoading, setSpecWarehouseLoading] = useState(false);
  const [catalogSpecOptions, setCatalogSpecOptions] = useState<string[]>([]);
  const [catalogThicknessOptions, setCatalogThicknessOptions] = useState<string[]>([]);

  const [running, setRunning] = useState(false);
  const [showDryRun, setShowDryRun] = useState(false);
  const [dryRunItems, setDryRunItems] = useState<DryRunItem[]>([]);

  const take = 100;
  const skip = 0;

  const queryString = useMemo(() => {
    const usp = new URLSearchParams();
    if (productType) usp.set("productType", productType);
    if (enabled !== "all") usp.set("enabled", enabled === "enabled" ? "true" : "false");
    if (usage !== "all") usp.set("usage", usage);
    if (q.trim()) usp.set("q", q.trim());
    usp.set("take", String(take));
    usp.set("skip", String(skip));
    return usp.toString();
  }, [productType, enabled, usage, q]);

  const fetchList = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/admin/news-basket?${queryString}`, { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.error || "加载失败");
      setItems(Array.isArray(data.items) ? data.items : []);
      setTotal(toNum(data.total, 0));
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : "加载失败");
      setItems([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [queryString]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const fetchSourceOptions = useCallback(async (targetProductType: string) => {
    if (!targetProductType) {
      setSourceOptions([]);
      return;
    }
    try {
      setSourceLoading(true);
      const res = await fetch(
        `/api/admin/news-basket/source-options?productType=${encodeURIComponent(targetProductType)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.error || "加载来源失败");
      setSourceOptions(Array.isArray(data.items) ? data.items : []);
    } catch (error) {
      console.error(error);
      setSourceOptions([]);
      toast.error(error instanceof Error ? error.message : "加载来源失败");
    } finally {
      setSourceLoading(false);
    }
  }, []);

  const fetchSpecWarehouseOptions = useCallback(async (targetProductType: string) => {
    if (!targetProductType) {
      setSpecWarehouseOptions([]);
      return;
    }
    try {
      setSpecWarehouseLoading(true);
      const res = await fetch(
        `/api/admin/news-basket/spec-warehouse-options?productType=${encodeURIComponent(targetProductType)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.error || "加载规格/仓库失败");
      setSpecWarehouseOptions(Array.isArray(data.items) ? data.items : []);
      setCatalogSpecOptions(
        Array.isArray(data.catalog?.specOptions) ? data.catalog.specOptions : []
      );
      setCatalogThicknessOptions(
        Array.isArray(data.catalog?.thicknessOptions) ? data.catalog.thicknessOptions : []
      );
    } catch (error) {
      console.error(error);
      setSpecWarehouseOptions([]);
      setCatalogSpecOptions([]);
      setCatalogThicknessOptions([]);
      toast.error(error instanceof Error ? error.message : "加载规格/仓库失败");
    } finally {
      setSpecWarehouseLoading(false);
    }
  }, []);

  function openCreate() {
    setForm(EMPTY_FORM);
    setShowForm(true);
  }

  function openEdit(item: BasketItem) {
    const parsed = splitSpecAndThickness(item.specText || "", item.productType || "");
    setForm({
      id: item.id,
      productType: item.productType || "",
      specText: parsed.spec,
      thickness: parsed.thickness,
      warehouseName: item.warehouseName || "",
      sourceKey: item.sourceKey || "",
      sourceName: item.sourceName || "",
      note: item.note || "",
      enabled: !!item.enabled,
      useForNews: item.useForNews !== false,
      useForMarket: !!item.useForMarket,
      sortOrder: String(item.sortOrder ?? 0),
    });
    setShowForm(true);
  }

  useEffect(() => {
    if (!showForm) return;
    fetchSourceOptions(form.productType);
    fetchSpecWarehouseOptions(form.productType);
  }, [showForm, form.productType, fetchSourceOptions, fetchSpecWarehouseOptions]);

  const specOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of specWarehouseOptions) {
      const parsed = splitSpecAndThickness(item.specText || "", form.productType, item.thickness);
      if (parsed.spec) set.add(parsed.spec);
    }
    for (const spec of catalogSpecOptions) {
      const s = String(spec || "").trim();
      if (s) set.add(s);
    }
    if (form.specText && !set.has(form.specText)) set.add(form.specText);
    return Array.from(set.values());
  }, [specWarehouseOptions, catalogSpecOptions, form.productType, form.specText]);

  const thicknessOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of specWarehouseOptions) {
      const parsed = splitSpecAndThickness(item.specText || "", form.productType, item.thickness);
      if (!form.specText || parsed.spec !== form.specText) continue;
      const rowThickness = String(item.thickness || "").trim();
      if (rowThickness) set.add(rowThickness);
      if (parsed.thickness) set.add(parsed.thickness);
    }
    for (const thickness of catalogThicknessOptions) {
      const t = String(thickness || "").trim();
      if (t) set.add(t);
    }
    if (form.thickness && !set.has(form.thickness)) set.add(form.thickness);
    return Array.from(set.values());
  }, [
    specWarehouseOptions,
    catalogThicknessOptions,
    form.productType,
    form.specText,
    form.thickness,
  ]);

  const warehouseOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of specWarehouseOptions) {
      const parsed = splitSpecAndThickness(item.specText || "", form.productType, item.thickness);
      const itemSpec = parsed.spec;
      const itemThickness = String(item.thickness || parsed.thickness || "").trim();

      if (form.specText && itemSpec !== form.specText) continue;
      if (form.thickness && itemThickness && itemThickness !== form.thickness) continue;
      if (item.warehouseName) set.add(item.warehouseName);
    }
    if (form.warehouseName && !set.has(form.warehouseName)) set.add(form.warehouseName);
    return Array.from(set.values());
  }, [specWarehouseOptions, form.productType, form.specText, form.thickness, form.warehouseName]);

  function applySourceByKey(sourceKey: string) {
    const key = sourceKey.trim();
    const hit = sourceOptions.find((x) => x.sourceKey === key);
    setForm((prev) => ({
      ...prev,
      sourceKey: key,
      sourceName: hit?.sourceName || prev.sourceName,
    }));
  }

  function applySourceByName(sourceName: string) {
    const name = sourceName.trim();
    const hit = sourceOptions.find((x) => x.sourceName === name);
    setForm((prev) => ({
      ...prev,
      sourceName: name,
      sourceKey: hit?.sourceKey || prev.sourceKey,
    }));
  }

  async function submitForm() {
    const normalizedSpecText = normalizeSpecText(
      buildSpecText(form.specText, form.thickness, form.productType)
    );
    if (!form.productType.trim()) return toast.error("品类不能为空");
    if (!normalizedSpecText) return toast.error("规格不能为空");
    if (!form.warehouseName.trim()) return toast.error("仓库不能为空");
    if (!form.useForNews && !form.useForMarket) {
      return toast.error("用途至少选择一个：新闻或市场");
    }

    try {
      setSaving(true);
      const payload = {
        productType: form.productType.trim(),
        specText: normalizedSpecText,
        warehouseName: form.warehouseName.trim(),
        sourceKey: form.sourceKey.trim() || "",
        sourceName: form.sourceName.trim() || null,
        note: form.note.trim() || null,
        enabled: form.enabled,
        useForNews: form.useForNews,
        useForMarket: form.useForMarket,
        sortOrder: toNum(form.sortOrder, 0),
      };

      const isEdit = !!form.id;
      const url = isEdit ? `/api/admin/news-basket?id=${form.id}` : "/api/admin/news-basket";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.error || "保存失败");

      toast.success(isEdit ? "更新成功" : "新增成功");
      setShowForm(false);
      await fetchList();
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function removeItem(item: BasketItem) {
    if (!window.confirm(`确定删除 ID=${item.id} 吗？`)) return;
    try {
      const res = await fetch(`/api/admin/news-basket?id=${item.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.error || "删除失败");
      toast.success("删除成功");
      await fetchList();
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : "删除失败");
    }
  }

  async function toggleEnabled(item: BasketItem, next: boolean) {
    try {
      const res = await fetch(`/api/admin/news-basket?id=${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.error || "状态更新失败");
      setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, enabled: next } : x)));
      toast.success(next ? "已启用" : "已停用");
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : "状态更新失败");
    }
  }

  async function updateSortOrder(item: BasketItem, raw: string) {
    const sortOrder = toNum(raw, item.sortOrder);
    try {
      const res = await fetch(`/api/admin/news-basket?id=${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sortOrder }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.error || "排序更新失败");
      await fetchList();
      toast.success("排序已更新");
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : "排序更新失败");
    }
  }

  async function triggerGenerateNews(dryRun: boolean) {
    try {
      setRunning(true);
      const res = await fetch("/api/admin/news-basket/generate-news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dryRun }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.error || "触发失败");
      setDryRunItems(Array.isArray(data.items) ? data.items : []);
      setShowDryRun(true);
      toast.success(data.message || "触发成功");
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : "触发失败");
    } finally {
      setRunning(false);
    }
  }

  return (
    <main className="p-6 md:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">新闻报价篮子配置（产品+规格+仓库）</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => triggerGenerateNews(true)}
            disabled={running}
            className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
          >
            <WandSparkles size={16} />
            模拟生成新闻（DryRun）
          </button>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
          >
            <PlusCircle size={18} /> 新增
          </button>
        </div>
      </div>

      <div className="mb-4 grid gap-2 rounded-xl border bg-white p-3 md:grid-cols-5">
        <select
          className="rounded border px-3 py-2 text-sm"
          value={productType}
          onChange={(e) => setProductType(e.target.value)}
        >
          <option value="">全部品类</option>
          {PRODUCT_TYPE_OPTIONS.map((x) => (
            <option key={x.code} value={x.code}>
              {x.label} ({x.code})
            </option>
          ))}
        </select>

        <select
          className="rounded border px-3 py-2 text-sm"
          value={enabled}
          onChange={(e) => setEnabled(e.target.value)}
        >
          <option value="all">全部状态</option>
          <option value="enabled">仅启用</option>
          <option value="disabled">仅停用</option>
        </select>

        <select
          className="rounded border px-3 py-2 text-sm"
          value={usage}
          onChange={(e) => setUsage(e.target.value)}
        >
          <option value="all">全部用途</option>
          <option value="news">用于新闻</option>
          <option value="market">用于市场</option>
          <option value="both">新闻+市场</option>
        </select>

        <input
          className="rounded border px-3 py-2 text-sm"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="搜索：规格 / 来源键 / 仓库 / 备注"
        />

        <button
          onClick={fetchList}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded border px-3 py-2 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> 刷新
        </button>
      </div>

      <div className="mb-2 text-xs text-gray-500">总计：{total}</div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr className="text-center text-gray-700">
              <th className="px-3 py-2">启用</th>
              <th className="px-3 py-2">排序</th>
              <th className="px-3 py-2">品类</th>
              <th className="px-3 py-2">规格</th>
              <th className="px-3 py-2">仓库</th>
              <th className="px-3 py-2">用途</th>
              <th className="px-3 py-2">来源键</th>
              <th className="px-3 py-2">来源名称</th>
              <th className="px-3 py-2">更新时间</th>
              <th className="px-3 py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            {!items.length ? (
              <tr>
                <td colSpan={10} className="px-3 py-8 text-center text-gray-400">
                  暂无数据
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="border-t text-center">
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(e) => toggleEnabled(item, e.target.checked)}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      defaultValue={item.sortOrder}
                      className="w-20 rounded border px-2 py-1 text-center"
                      onBlur={(e) => updateSortOrder(item, e.target.value)}
                    />
                  </td>
                  <td className="px-3 py-2 font-semibold">{item.productType}</td>
                  <td className="px-3 py-2">{item.specText}</td>
                  <td className="px-3 py-2">{item.warehouseName}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center justify-center gap-1">
                      {item.useForNews ? (
                        <span className="rounded-full bg-blue-50 px-2 py-1 text-xs text-blue-700">
                          新闻
                        </span>
                      ) : null}
                      {item.useForMarket ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs text-emerald-700">
                          市场
                        </span>
                      ) : null}
                      {!item.useForNews && !item.useForMarket ? (
                        <span className="rounded-full bg-gray-100 px-2 py-1 text-xs text-gray-500">
                          未分配
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-3 py-2">{item.sourceKey || "-"}</td>
                  <td className="px-3 py-2">{item.sourceName || "-"}</td>
                  <td className="px-3 py-2">
                    {item.updatedAt ? formatDateTimeInShanghai(item.updatedAt) : "-"}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center justify-center gap-3">
                      <button
                        className="text-blue-600 hover:underline"
                        onClick={() => openEdit(item)}
                      >
                        编辑
                      </button>
                      <button
                        className="text-red-600 hover:underline"
                        onClick={() => removeItem(item)}
                      >
                        删除
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
          <div className="w-full max-w-2xl rounded-xl bg-white p-5 shadow-xl">
            <h2 className="mb-4 text-lg font-semibold">{form.id ? "编辑篮子项" : "新增篮子项"}</h2>

            <div className="grid gap-3 md:grid-cols-2">
              <label className="text-sm">
                <div className="mb-1 text-gray-600">品类（productType）*</div>
                <select
                  className="w-full rounded border px-3 py-2"
                  value={form.productType}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      productType: e.target.value,
                      sourceKey: "",
                      sourceName: "",
                      specText: "",
                      thickness: "",
                      warehouseName: "",
                    }))
                  }
                >
                  {PRODUCT_TYPE_OPTIONS.map((x) => (
                    <option key={x.code} value={x.code}>
                      {x.label} ({x.code})
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm">
                <div className="mb-1 text-gray-600">规格（specText）*</div>
                <select
                  className="w-full rounded border px-3 py-2"
                  value={form.specText}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      specText: e.target.value,
                      thickness: "",
                      warehouseName: "",
                    }))
                  }
                >
                  <option value="">{specWarehouseLoading ? "加载规格中..." : "请选择规格"}</option>
                  {specOptions.map((spec) => (
                    <option key={spec} value={spec}>
                      {spec}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm">
                <div className="mb-1 text-gray-600">厚度（thickness，可选）</div>
                <select
                  className="w-full rounded border px-3 py-2"
                  value={form.thickness}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, thickness: e.target.value, warehouseName: "" }))
                  }
                  disabled={!form.specText}
                >
                  <option value="">
                    {!form.specText
                      ? "请先选择规格"
                      : specWarehouseLoading
                        ? "加载厚度中..."
                        : "请选择厚度（可留空）"}
                  </option>
                  {thicknessOptions.map((thickness) => (
                    <option key={thickness} value={thickness}>
                      {thickness}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm">
                <div className="mb-1 text-gray-600">仓库（warehouseName）*</div>
                <select
                  className="w-full rounded border px-3 py-2"
                  value={form.warehouseName}
                  onChange={(e) => setForm((p) => ({ ...p, warehouseName: e.target.value }))}
                  disabled={!form.specText}
                >
                  <option value="">
                    {!form.specText
                      ? "请先选择规格"
                      : specWarehouseLoading
                        ? "加载仓库中..."
                        : "请选择仓库"}
                  </option>
                  {warehouseOptions.map((warehouse) => (
                    <option key={warehouse} value={warehouse}>
                      {warehouse}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm">
                <div className="mb-1 text-gray-600">排序（sortOrder）</div>
                <input
                  type="number"
                  className="w-full rounded border px-3 py-2"
                  value={form.sortOrder}
                  onChange={(e) => setForm((p) => ({ ...p, sortOrder: e.target.value }))}
                />
              </label>

              <label className="text-sm">
                <div className="mb-1 text-gray-600">来源键（sourceKey，可选）</div>
                {sourceOptions.length > 0 ? (
                  <select
                    className="w-full rounded border px-3 py-2"
                    value={form.sourceKey}
                    onChange={(e) => applySourceByKey(e.target.value)}
                  >
                    <option value="">{sourceLoading ? "加载来源中..." : "请选择（可留空）"}</option>
                    {sourceOptions.map((opt) => (
                      <option key={`k-${opt.sourceKey}`} value={opt.sourceKey}>
                        {opt.sourceKey}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="w-full rounded border px-3 py-2"
                    value={form.sourceKey}
                    onChange={(e) => setForm((p) => ({ ...p, sourceKey: e.target.value }))}
                    placeholder="如 FACTORY:天钢"
                  />
                )}
              </label>

              <label className="text-sm">
                <div className="mb-1 text-gray-600">来源名称（sourceName，可选）</div>
                {sourceOptions.length > 0 ? (
                  <select
                    className="w-full rounded border px-3 py-2"
                    value={form.sourceName}
                    onChange={(e) => applySourceByName(e.target.value)}
                  >
                    <option value="">{sourceLoading ? "加载来源中..." : "请选择（可留空）"}</option>
                    {sourceOptions.map((opt) => (
                      <option key={`n-${opt.sourceKey}`} value={opt.sourceName}>
                        {opt.sourceName}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="w-full rounded border px-3 py-2"
                    value={form.sourceName}
                    onChange={(e) => setForm((p) => ({ ...p, sourceName: e.target.value }))}
                  />
                )}
              </label>

              <label className="text-sm md:col-span-2">
                <div className="mb-1 text-gray-600">备注（note，可选）</div>
                <input
                  className="w-full rounded border px-3 py-2"
                  value={form.note}
                  onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
                  placeholder="例如：关注异常波动"
                />
              </label>

              <label className="inline-flex items-center gap-2 text-sm md:col-span-2">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))}
                />
                启用
              </label>

              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.useForNews}
                  onChange={(e) => setForm((p) => ({ ...p, useForNews: e.target.checked }))}
                />
                用于新闻
              </label>

              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.useForMarket}
                  onChange={(e) => setForm((p) => ({ ...p, useForMarket: e.target.checked }))}
                />
                用于市场走势图
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                className="rounded border px-4 py-2 text-sm"
                onClick={() => setShowForm(false)}
                disabled={saving}
              >
                取消
              </button>
              <button
                className="rounded bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
                onClick={submitForm}
                disabled={saving}
              >
                {saving ? "保存中..." : "保存"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDryRun && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
          <div className="w-full max-w-4xl rounded-xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">DryRun 预览结果</h2>
              <button
                className="rounded border px-3 py-1 text-sm"
                onClick={() => setShowDryRun(false)}
              >
                关闭
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto rounded border">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50">
                  <tr className="text-center text-gray-700">
                    <th className="px-3 py-2">状态</th>
                    <th className="px-3 py-2">品类</th>
                    <th className="px-3 py-2">规格</th>
                    <th className="px-3 py-2">仓库</th>
                    <th className="px-3 py-2">价格</th>
                    <th className="px-3 py-2">涨跌</th>
                    <th className="px-3 py-2">预览文案</th>
                  </tr>
                </thead>
                <tbody>
                  {!dryRunItems.length ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-gray-400">
                        暂无预览数据
                      </td>
                    </tr>
                  ) : (
                    dryRunItems.map((it) => (
                      <tr
                        key={`${it.id}-${it.productType}-${it.specText}-${it.warehouseName}`}
                        className="border-t"
                      >
                        <td className="px-3 py-2 text-center">
                          {it.status === "ok" ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs text-emerald-700">
                              正常
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-100 px-2 py-1 text-xs text-amber-700">
                              缺少今日价
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center">{it.productType}</td>
                        <td className="px-3 py-2 text-center">{it.specText}</td>
                        <td className="px-3 py-2 text-center">{it.warehouseName}</td>
                        <td className="px-3 py-2 text-center">{it.price ?? "-"}</td>
                        <td className="px-3 py-2 text-center">{it.delta}</td>
                        <td className="px-3 py-2">{it.line}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
