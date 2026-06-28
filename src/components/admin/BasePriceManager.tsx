// src/components/admin/BasePriceManager.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Save,
  RefreshCw,
  X,
  MapPin,
  Pencil,
  Navigation,
  LayoutGrid,
  Eye,
  EyeOff,
} from "lucide-react";
import toast from "react-hot-toast";
import MapPicker from "@/components/common/MapPicker";
import { formatDateTimeInShanghai } from "@/lib/date";
import { BASE_PRICE_PRODUCTS } from "@/lib/productCatalog";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

type BasePriceItem = {
  id: number;
  productType: string;
  factory: string;
  basePrice: number;
  includeTax: boolean;
  discountRate: number;
  warehouseName?: string;
  latitude?: number | null;
  longitude?: number | null;
  updatedAt?: string | null;
  isPublished: boolean;
};

type GenerateMatrixResponse = {
  ok?: boolean;
  count?: number;
  error?: string;
  message?: string;
  msg?: string;
  syncWarnings?: string[];
};

function pick<T = unknown>(obj: unknown, keys: string[], fallback: T): T {
  for (const k of keys) {
    const v = obj?.[k];
    if (v !== undefined && v !== null && v !== "") return v as T;
  }
  return fallback;
}

function toNumberSafe(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toStr(v: unknown) {
  return (v ?? "").toString().trim();
}

function toBoolPublished(v: unknown) {
  if (v === false || v === 0 || v === "0" || v === "false") return false;
  return true;
}

function normalizeRow(r: unknown): BasePriceItem {
  return {
    id: toNumberSafe(pick(r, ["id"], 0), 0),
    productType: String(pick(r, ["productType", "product_type"], "") || ""),
    factory: String(pick(r, ["factory", "source"], "") || ""),
    basePrice: toNumberSafe(pick(r, ["basePrice", "base_price"], 0), 0),
    includeTax: Boolean(pick(r, ["includeTax", "include_tax"], false)),
    discountRate: toNumberSafe(pick(r, ["discountRate", "discount_rate"], 0.08), 0.08),
    warehouseName: String(pick(r, ["warehouseName", "warehouse_name"], "") || ""),
    latitude: pick(r, ["latitude"], null),
    longitude: pick(r, ["longitude"], null),
    updatedAt: pick(r, ["updatedAt", "updated_at"], null),
    isPublished: toBoolPublished(pick(r, ["isPublished", "is_published"], true)),
  };
}

const PRODUCT_TYPES: Record<string, string> = Object.fromEntries(
  BASE_PRICE_PRODUCTS.map((p) => [p.code, p.label])
);

export default function BasePriceManager({
  onMatrixGenerated,
}: {
  onMatrixGenerated?: (count: number) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [list, setList] = useState<BasePriceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [flatSyncing, setFlatSyncing] = useState(false);
  const [flatStatus, setFlatStatus] = useState<{
    updatedAt: string | null;
    count: number;
  } | null>(null);

  const [warehouseName, setWarehouseName] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [mapOpen, setMapOpen] = useState(false);

  const currentSearch = searchParams.toString();
  const currentFrom = `${pathname}${currentSearch ? `?${currentSearch}` : ""}`;
  const [editingId, setEditingId] = useState<number | null>(null);

  const [form, setForm] = useState({
    product_type: "strip_hot",
    source: "",
    base_price: "",
    include_tax: true,
    discount_rate: "0.08",
    profit_with_tax: "",
    profit_without_tax: "",
  });

  // ✅ NEW：来源下拉候选（来自规则库）
  const [sourceOptions, setSourceOptions] = useState<string[]>([]);

  // 快照更新状态
  const [snapshotUpdating, setSnapshotUpdating] = useState(false);

  async function fetchFlatStatus(productType = form.product_type) {
    try {
      const res = await fetch(
        `/api/admin/flat-price/status?productType=${encodeURIComponent(productType)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => null);
      if (data?.ok) {
        setFlatStatus({
          updatedAt: data.updatedAt || null,
          count: Number(data.count || 0) || 0,
        });
      } else {
        setFlatStatus(null);
      }
    } catch {
      setFlatStatus(null);
    }
  }

  async function runFlatSync(productType = form.product_type) {
    try {
      setFlatSyncing(true);
      const res = await fetch("/api/admin/flat-price/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productType }),
      });
      const data = await res.json().catch(() => null);
      if (data?.ok) {
        toast.success(`✅ 扁平表同步成功（${data.count || 0} 条）`);
        await fetchFlatStatus(productType);
      } else {
        toast.error("❌ 扁平表同步失败：" + (data?.msg || "未知错误"));
      }
    } catch (err: unknown) {
      console.error("扁平表同步失败：", err);
      toast.error("❌ 扁平表同步失败：" + (err instanceof Error ? err.message : "网络错误"));
    } finally {
      setFlatSyncing(false);
    }
  }

  async function fetchSourceOptions(productType: string) {
    try {
      const res = await fetch(
        `/api/admin/price-rules/sources?productType=${encodeURIComponent(productType)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (data?.ok) setSourceOptions(Array.isArray(data.items) ? data.items : []);
      else setSourceOptions([]);
    } catch {
      setSourceOptions([]);
    }
  }

  async function updateSnapshot() {
    try {
      setSnapshotUpdating(true);

      const res = await fetch("/api/admin/market/snapshot-manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      const data = await res.json();
      if (data?.ok) {
        toast.success("✅ 快照更新成功！首页右侧市场数据将在几分钟内更新。");
      } else {
        toast.error("❌ 快照更新失败：" + (data?.error || data?.message || "未知错误"));
      }
    } catch (err: unknown) {
      console.error("更新快照失败：", err);
      toast.error("❌ 快照更新失败：" + (err instanceof Error ? err.message : "网络错误"));
    } finally {
      setSnapshotUpdating(false);
    }
  }

  async function loadProfit(productType = form.product_type) {
    try {
      const res = await fetch("/api/admin/profit-rules", { cache: "no-store" });
      const data = await res.json();
      if (data?.ok) {
        const items = Array.isArray(data.items) ? data.items : [];
        const rule = items.find(
          (r: Record<string, unknown>) => String(r.productType) === String(productType)
        );
        if (rule) {
          setForm((prev) => ({
            ...prev,
            profit_with_tax: String(rule.profitWithTax ?? rule.profit_with_tax ?? ""),
            profit_without_tax: String(rule.profitWithoutTax ?? rule.profit_without_tax ?? ""),
          }));
        }
      }
    } catch (err) {
      console.error("加载利润失败：", err);
    }
  }

  async function fetchBasePrices() {
    try {
      setLoading(true);
      setMsg(null);

      const res = await fetch("/api/admin/base-prices", { cache: "no-store" });
      const data = await res.json();

      const raw = Array.isArray(data) ? data : data?.items || data?.rows || data?.data || [];
      const rows = (Array.isArray(raw) ? raw : []).map(normalizeRow);
      setList(rows);
    } catch (e) {
      console.error(e);
      setMsg("❌ 加载基础价列表失败");
      setList([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchBasePrices();
    loadProfit();
    fetchSourceOptions(form.product_type); // ✅ NEW：初始化就拉一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ✅ 当品类变更时：刷新来源候选
  useEffect(() => {
    fetchSourceOptions(form.product_type);
  }, [form.product_type]);

  function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      setMsg("⚠️ 当前浏览器不支持定位功能");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude);
        setLongitude(pos.coords.longitude);
        setMsg("✅ 已获取当前位置坐标");
      },
      (err) => {
        console.error("定位失败", err);
        setMsg("❌ 无法获取当前位置");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  async function handleSaveAll() {
    if (!toStr(form.source) || !form.base_price) {
      setMsg("⚠️ 请填写来源和基础价格");
      return;
    }

    setSaving(true);
    setMsg(null);

    try {
      const payload = {
        productType: form.product_type,
        factory: toStr(form.source), // ✅ 仍用 factory 存来源名（最小改法）
        basePrice: Number(form.base_price),
        includeTax: form.include_tax === true,
        discountRate: Number(form.discount_rate || 0.08),
        warehouseName: warehouseName || null,
        latitude: latitude ?? null,
        longitude: longitude ?? null,
        profitWithTax: Number(form.profit_with_tax || 0),
        profitWithoutTax: Number(form.profit_without_tax || 0),
      };

      const url = editingId ? `/api/admin/base-prices?id=${editingId}` : "/api/admin/base-prices";
      const method = editingId ? "PATCH" : "POST";

      const res1 = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data1 = await res1.json();

      if (!data1?.ok) {
        setMsg("❌ 保存基础价格失败：" + (data1?.error || data1?.message || ""));
        setSaving(false);
        return;
      }

      const basePriceId: number | null =
        (typeof data1.basePriceId === "number" ? data1.basePriceId : null) ?? (editingId || null);

      if (!basePriceId) {
        setMsg("❌ 保存成功，但没有拿到 basePriceId");
        setSaving(false);
        return;
      }

      const res2 = await fetch("/api/admin/profit-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productType: form.product_type,
          profit_with_tax: Number(form.profit_with_tax || 0),
          profit_without_tax: Number(form.profit_without_tax || 0),
        }),
      });

      const data2 = await res2.json();
      if (!data2?.ok) {
        setMsg("❌ 基础价已保存，但利润保存失败：" + (data2?.error || data2?.message || ""));
        setSaving(false);
        return;
      }

      const resGenerate = await fetch("/api/admin/generate-matrix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          basePriceId,
          productType: form.product_type,
        }),
      });

      const dataGenerate = (await resGenerate.json()) as GenerateMatrixResponse;

      if (!resGenerate.ok || !dataGenerate?.ok) {
        setMsg(
          "❌ 基础价已保存，但规格矩阵生成失败：" +
            (dataGenerate?.error || dataGenerate?.message || dataGenerate?.msg || "未知错误")
        );
        setSaving(false);
        return;
      }

      setSuccessMsg(`🎉 规格矩阵已生成（共 ${dataGenerate.count} 条）`);
      setTimeout(() => setSuccessMsg(null), 3000);
      if (onMatrixGenerated) onMatrixGenerated(dataGenerate.count);

      if (dataGenerate.syncWarnings?.length) {
        setMsg(
          `⚠️ 基础价和规格矩阵已保存，但同步扁平表/行情快照失败。请网络恢复后手动同步：${dataGenerate.syncWarnings.join("；")}`
        );
      }

      setEditingId(null);

      await fetchBasePrices();
      await loadProfit(form.product_type);
      await fetchSourceOptions(form.product_type); // ✅ NEW：保存后刷新来源候选（防止新增来源）
    } catch (e) {
      console.error(e);
      setMsg("❌ 网络异常，保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm("确定删除？")) return;
    try {
      const res = await fetch(`/api/admin/base-prices?id=${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data?.ok) {
        setList((prev) => prev.filter((item) => item.id !== id));
        if (editingId === id) setEditingId(null);
      } else {
        setMsg("❌ 删除失败：" + (data?.error || data?.message || ""));
      }
    } catch (e) {
      console.error(e);
      setMsg("❌ 删除失败：网络异常");
    }
  }

  async function handleTogglePublish(item: BasePriceItem) {
    const nextPublished = !item.isPublished;
    const actionText = nextPublished ? "上架" : "下架";
    if (!window.confirm(`确定${actionText}这条基础价格？`)) return;

    try {
      const res = await fetch(`/api/admin/base-prices?id=${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublished: nextPublished }),
      });
      const data = await res.json().catch(() => null);

      if (data?.ok) {
        setList((prev) =>
          prev.map((row) => (row.id === item.id ? { ...row, isPublished: nextPublished } : row))
        );
        toast.success(`已${actionText}`);
        await fetchFlatStatus(item.productType);
      } else {
        setMsg(`❌ ${actionText}失败：${data?.error || data?.message || "未知错误"}`);
      }
    } catch (e) {
      console.error(e);
      setMsg(`❌ ${actionText}失败：网络异常`);
    }
  }

  function handleEdit(item: BasePriceItem) {
    setEditingId(item.id);
    setForm((prev) => ({
      ...prev,
      product_type: item.productType,
      source: item.factory || "",
      base_price: String(item.basePrice ?? ""),
      include_tax: item.includeTax ?? true,
      discount_rate:
        item.discountRate !== undefined ? String(item.discountRate) : prev.discount_rate,
    }));
    setWarehouseName(item.warehouseName || "");
    setLatitude(item.latitude ?? null);
    setLongitude(item.longitude ?? null);
    loadProfit(item.productType);
    fetchSourceOptions(item.productType); // ✅ NEW
    fetchFlatStatus(item.productType);
    setMsg(`✏️ 正在修改：${PRODUCT_TYPES[item.productType] || item.productType}`);
  }

  function handleCancelEdit() {
    setEditingId(null);
    setMsg(null);
  }

  useEffect(() => {
    fetchFlatStatus(form.product_type);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inputClass =
    "h-8 w-full rounded-md border border-gray-300 px-2 py-1 text-xs shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-all placeholder-gray-300";
  const labelClass = "mb-1 block text-xs font-medium text-gray-500";

  const sourceDatalistId = useMemo(
    () => `base-price-source-list-${form.product_type}`,
    [form.product_type]
  );

  return (
    <div className="bg-white border rounded-xl shadow-sm p-4 flex flex-col min-h-[calc(100vh-180px)]">
      {successMsg && (
        <div className="mb-2 p-2 rounded-lg bg-emerald-50 text-emerald-700 text-xs border border-emerald-200 animate-fade-in">
          {successMsg}
        </div>
      )}

      <div className="flex items-center justify-between mb-4 pb-2 border-b border-gray-100">
        <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2">
          <span className="h-4 w-1 bg-blue-600 rounded-full"></span>
          基础价格维护
          {editingId && (
            <span className="text-[10px] bg-orange-100 text-orange-600 px-2 py-0.5 rounded-full ml-2">
              编辑模式
            </span>
          )}
          {loading && <span className="text-[10px] text-gray-400">加载中…</span>}
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchBasePrices}
            className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-800 hover:bg-gray-100 px-2 py-1 rounded transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            刷新
          </button>
          <button
            onClick={updateSnapshot}
            disabled={snapshotUpdating}
            className="flex items-center gap-1 text-xs text-green-600 hover:text-green-800 hover:bg-green-50 px-2 py-1 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${snapshotUpdating ? "animate-spin" : ""}`} />
            {snapshotUpdating ? "更新中..." : "更新快照"}
          </button>
        </div>
      </div>

      {/* ======================== 表单区域 ======================== */}
      <div className="space-y-3 mb-6">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>品类</label>
            <select
              className={inputClass}
              value={form.product_type}
              onChange={(e) => {
                const v = e.target.value;
                setForm((prev) => ({ ...prev, product_type: v }));
                loadProfit(v);
                // ✅ 切品类时，如果不是编辑模式，可选择性清空来源（避免错选）
                if (!editingId) setForm((prev) => ({ ...prev, source: "" }));
              }}
              disabled={!!editingId}
            >
              {BASE_PRICE_PRODUCTS.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>价格来源 (厂家)</label>

            {/* ✅ 可输入 + 可下拉（来源来自规则库） */}
            <input
              className={inputClass}
              list={sourceDatalistId}
              placeholder="从规则库选择，或手动输入：天钢、丰隆..."
              value={form.source}
              onChange={(e) => setForm((prev) => ({ ...prev, source: e.target.value }))}
            />

            <datalist id={sourceDatalistId}>
              {sourceOptions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>

            <div className="mt-1 flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
              <button
                type="button"
                onClick={() => fetchSourceOptions(form.product_type)}
                className="text-[8px] sm:text-[10px] text-gray-500 hover:text-gray-800 underline leading-tight"
              >
                重新加载来源
              </button>
              <span className="text-[8px] sm:text-[10px] text-gray-400 leading-tight">
                （来源来自右侧已保存规则）
              </span>
            </div>
          </div>
        </div>

        {/* Row 2: 基础价格 + 税点 */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>基础价格 (元/吨)</label>
            <input
              type="number"
              className={`${inputClass} font-semibold text-gray-900`}
              placeholder="3800"
              value={form.base_price}
              onChange={(e) => setForm((prev) => ({ ...prev, base_price: e.target.value }))}
            />
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className={labelClass}>下浮点</label>
              <input
                type="number"
                step="0.01"
                className={inputClass}
                placeholder="0.08"
                value={form.discount_rate}
                onChange={(e) => setForm((prev) => ({ ...prev, discount_rate: e.target.value }))}
              />
            </div>
            <label className="flex items-center text-xs h-8 px-2 bg-gray-50 rounded border cursor-pointer hover:bg-gray-100">
              <input
                type="checkbox"
                className="mr-1.5"
                checked={form.include_tax}
                onChange={(e) => setForm((prev) => ({ ...prev, include_tax: e.target.checked }))}
              />
              含税
            </label>
          </div>
        </div>

        {/* Row 3: 仓库 */}
        <div>
          <label className={labelClass}>仓库名称 (可选)</label>
          <input
            className={inputClass}
            placeholder="如：大邱庄一库"
            value={warehouseName}
            onChange={(e) => setWarehouseName(e.target.value)}
          />
        </div>

        {/* Row 4: 坐标选点 */}
        <div className="bg-gray-50/50 p-2.5 rounded-lg border border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-medium text-gray-500">仓库坐标 (经纬度)</label>
            <div className="flex gap-2">
              <button
                onClick={handleUseCurrentLocation}
                className="flex items-center gap-1 text-[10px] text-blue-600 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded hover:bg-blue-100 transition-colors"
              >
                <Navigation className="w-3 h-3" /> 当前位置
              </button>
              <button
                onClick={() => setMapOpen(true)}
                className="flex items-center gap-1 text-[10px] text-purple-600 bg-purple-50 border border-purple-100 px-2 py-0.5 rounded hover:bg-purple-100 transition-colors"
              >
                <MapPin className="w-3 h-3" /> 地图选点
              </button>
            </div>
          </div>
          <div className="flex gap-2">
            <input
              readOnly
              className={`${inputClass} bg-white text-gray-500`}
              value={latitude ?? ""}
              placeholder="纬度 Latitude"
            />
            <input
              readOnly
              className={`${inputClass} bg-white text-gray-500`}
              value={longitude ?? ""}
              placeholder="经度 Longitude"
            />
          </div>
        </div>

        {/* Row 5: 利润设置 */}
        <div className="bg-orange-50/30 p-2.5 rounded-lg border border-orange-100">
          <label className="text-xs font-semibold text-orange-800 mb-2 block">
            利润设置 (元/吨)
          </label>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="text-[10px] text-gray-500 block mb-1">要票利润</span>
              <input
                type="number"
                className={`${inputClass} border-orange-200 focus:border-orange-400`}
                placeholder="80"
                value={form.profit_with_tax}
                onChange={(e) => setForm((prev) => ({ ...prev, profit_with_tax: e.target.value }))}
              />
            </div>
            <div>
              <span className="text-[10px] text-gray-500 block mb-1">不要票利润</span>
              <input
                type="number"
                className={`${inputClass} border-orange-200 focus:border-orange-400`}
                placeholder="70"
                value={form.profit_without_tax}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, profit_without_tax: e.target.value }))
                }
              />
            </div>
          </div>
        </div>

        {/* 底部按钮栏 */}
        <div className="flex gap-2 mt-4 pt-2 border-t border-gray-100">
          {editingId && (
            <button
              onClick={handleCancelEdit}
              className="px-4 py-2 text-xs font-medium rounded-lg border text-gray-600 hover:bg-gray-50 transition-colors"
            >
              取消
            </button>
          )}
          <button
            onClick={handleSaveAll}
            disabled={saving}
            className={`flex-1 flex items-center justify-center gap-2 text-xs font-medium rounded-lg py-2.5 text-white shadow-sm transition-all ${
              saving
                ? "bg-blue-400 cursor-not-allowed"
                : editingId
                  ? "bg-orange-600 hover:bg-orange-700"
                  : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            <Save className="w-4 h-4" />
            {saving ? "处理中..." : editingId ? "保存修改" : "新增基础价格"}
          </button>
        </div>

        {msg && (
          <p
            className={`text-xs mt-2 text-center py-1 rounded ${
              msg.startsWith("⚠️") ? "text-amber-700 bg-amber-50" : "text-red-600 bg-red-50"
            }`}
          >
            {msg}
          </p>
        )}
      </div>

      {/* ======================== 列表区域 ======================== */}
      <div className="flex flex-col border-t pt-2">
        <h3 className="text-xs font-bold text-gray-700 mb-2 px-1">已配置价格列表</h3>

        <div className="max-h-96 overflow-y-auto pr-1 space-y-2 pb-2">
          {list.length === 0 ? (
            <div className="text-center py-8 text-gray-400 text-xs">暂无数据</div>
          ) : (
            list.map((item) => (
              <div
                key={item.id}
                className={`group border rounded-lg p-3 bg-white hover:shadow-sm transition-all ${
                  item.isPublished
                    ? "border-gray-200 hover:border-blue-300"
                    : "border-gray-200 bg-gray-50 opacity-75"
                }`}
              >
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-gray-800">
                        {PRODUCT_TYPES[item.productType] || item.productType}
                      </span>
                      <span className="bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded text-[10px] border border-blue-100">
                        {item.factory}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] border ${
                          item.isPublished
                            ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                            : "bg-gray-100 text-gray-500 border-gray-200"
                        }`}
                      >
                        {item.isPublished ? "上架中" : "已下架"}
                      </span>
                    </div>
                  </div>

                  <div className="flex gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() =>
                        router.push(
                          `/admin/spec-preview/${item.id}?from=${encodeURIComponent(currentFrom)}`
                        )
                      }
                      className="p-1.5 rounded-md hover:bg-purple-50 text-purple-600"
                      title="查看规格矩阵"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => handleEdit(item)}
                      className="p-1.5 rounded-md hover:bg-blue-50 text-blue-600"
                      title="修改"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => handleTogglePublish(item)}
                      className={`p-1.5 rounded-md ${
                        item.isPublished
                          ? "hover:bg-amber-50 text-amber-600"
                          : "hover:bg-emerald-50 text-emerald-600"
                      }`}
                      title={item.isPublished ? "下架" : "上架"}
                    >
                      {item.isPublished ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 rounded-md hover:bg-red-50 text-red-600"
                      title="删除"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-y-1 gap-x-4 text-xs text-gray-600">
                  <div className="flex justify-between">
                    <span className="text-gray-400">基础价:</span>
                    <span className="font-medium text-gray-900">{item.basePrice}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">含税:</span>
                    <span>{item.includeTax ? "是" : "否"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">下浮:</span>
                    <span className="text-orange-600 font-medium">{item.discountRate}</span>
                  </div>
                  <div className="col-span-2 flex justify-between border-t border-dashed pt-1 mt-1">
                    <span className="text-gray-400 truncate max-w-[120px]">
                      {item.warehouseName || "无仓库信息"}
                    </span>
                    <span className="text-[10px] text-gray-400">
                      {item.updatedAt ? String(item.updatedAt).slice(5, 16) : ""}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="rounded-lg border border-gray-200 bg-gray-50/60 px-3 py-2 text-xs text-gray-600 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <span className="font-semibold text-gray-800">扁平表同步</span>
            <span className="ml-2 text-[11px] text-gray-400">
              {flatStatus?.updatedAt
                ? `品类：${PRODUCT_TYPES[form.product_type] || form.product_type}；最近：${formatDateTimeInShanghai(flatStatus.updatedAt)}（${flatStatus.count} 条）`
                : `品类：${PRODUCT_TYPES[form.product_type] || form.product_type}；暂无记录`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => runFlatSync(form.product_type)}
            disabled={flatSyncing}
            className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 hover:bg-blue-50 px-2 py-1 rounded disabled:opacity-50 self-start sm:self-auto"
          >
            {flatSyncing ? "同步中..." : "手动同步"}
          </button>
        </div>
      </div>

      <MapPicker
        visible={mapOpen}
        onClose={() => setMapOpen(false)}
        onSelect={(lat, lng) => {
          setLatitude(lat);
          setLongitude(lng);
        }}
      />
    </div>
  );
}
