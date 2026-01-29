"use client";

import { useEffect, useState } from "react";
import { Save, RefreshCw } from "lucide-react";

const PRODUCT_TYPES: Record<string, string> = {
  strip_hot: "热轧带钢",
  strip_gi: "镀锌带钢",
  coil_gi: "镀锌卷",
  coil_ppgi: "彩涂卷",
  pipe: "管类",
  angle: "角钢",
  channel: "槽钢",
  h_beam: "H型钢",
};

type Supplier = {
  id: number;
  name: string;
  shortName?: string | null;
  contactPhone?: string | null;
  warehouseName?: string | null;
  warehouseAddr?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  isActive: boolean;
};

type SupplierRule = {
  id: number;
  supplierId: number;
  productType: string;
  discountRateOverride: number | null;
  profitWithTaxOverride: number | null;
  profitWithoutTaxOverride: number | null;
};

export default function SupplierManager() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [rules, setRules] = useState<SupplierRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // 新建供应商表单
  const [form, setForm] = useState({
    name: "",
    shortName: "",
    contactPhone: "",
    warehouseName: "",
    warehouseAddr: "",
  });

  async function fetchAll() {
    setLoading(true);
    try {
      const [sRes, rRes] = await Promise.all([
        fetch("/api/admin/suppliers"),
        fetch("/api/admin/supplier-rules"),
      ]);

      const sJson = await sRes.json();
      const rJson = await rRes.json();

      if (sJson.ok) setSuppliers(sJson.items || []);
      if (rJson.ok) setRules(rJson.items || []);
    } catch (err) {
      console.error(err);
      setMsg("❌ 读取供应商数据失败");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchAll();
  }, []);

  async function handleCreateSupplier() {
    if (!form.name.trim()) {
      setMsg("⚠️ 请填写供应商名称");
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.ok) {
        setForm({
          name: "",
          shortName: "",
          contactPhone: "",
          warehouseName: "",
          warehouseAddr: "",
        });
        fetchAll();
      } else {
        setMsg(`❌ 保存失败：${data.error}`);
      }
    } catch (err) {
      console.error(err);
      setMsg("❌ 网络错误，保存失败");
    } finally {
      setSaving(false);
    }
  }

  // 获取某个供应商 + 品类 当前规则
  function getRule(supplierId: number, productType: string): SupplierRule | undefined {
    return rules.find((r) => r.supplierId === supplierId && r.productType === productType);
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-4 flex flex-col h-full">
      {/* 标题栏 */}
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-800">供应商管理 & 税点 / 利润覆盖</h2>
        <button
          onClick={fetchAll}
          className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-800"
        >
          <RefreshCw className="w-3 h-3" />
          刷新
        </button>
      </div>

      {/* 新建供应商 */}
      <div className="space-y-2 mb-4">
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col">
            <label className="text-xs text-gray-500 mb-1">供应商名称</label>
            <input
              className="border rounded-lg px-2 py-1.5 text-xs"
              placeholder="如：丰龙钢铁"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            />
          </div>
          <div className="flex flex-col">
            <label className="text-xs text-gray-500 mb-1">简称（可选）</label>
            <input
              className="border rounded-lg px-2 py-1.5 text-xs"
              placeholder="如：丰龙"
              value={form.shortName}
              onChange={(e) => setForm((p) => ({ ...p, shortName: e.target.value }))}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col">
            <label className="text-xs text-gray-500 mb-1">电话（可选）</label>
            <input
              className="border rounded-lg px-2 py-1.5 text-xs"
              value={form.contactPhone}
              onChange={(e) => setForm((p) => ({ ...p, contactPhone: e.target.value }))}
            />
          </div>
          <div className="flex flex-col">
            <label className="text-xs text-gray-500 mb-1">仓库名称（可选）</label>
            <input
              className="border rounded-lg px-2 py-1.5 text-xs"
              placeholder="如：大邱庄一库"
              value={form.warehouseName}
              onChange={(e) => setForm((p) => ({ ...p, warehouseName: e.target.value }))}
            />
          </div>
        </div>

        <div className="flex flex-col">
          <label className="text-xs text-gray-500 mb-1">仓库地址（可选）</label>
          <input
            className="border rounded-lg px-2 py-1.5 text-xs"
            placeholder="可配合地图点选使用"
            value={form.warehouseAddr}
            onChange={(e) => setForm((p) => ({ ...p, warehouseAddr: e.target.value }))}
          />
        </div>

        <button
          onClick={handleCreateSupplier}
          disabled={saving}
          className={`w-full flex items-center justify-center gap-1 text-xs font-medium rounded-lg py-2 ${
            saving ? "bg-emerald-400 cursor-not-allowed" : "bg-emerald-600 hover:bg-emerald-700"
          } text-white`}
        >
          <Save className="w-4 h-4" />
          {saving ? "保存中..." : "新增供应商"}
        </button>

        {msg && <p className="text-xs mt-1 text-red-600">{msg}</p>}
      </div>

      {/* 供应商列表 + 税点 / 利润覆盖 */}
      <div className="border-t pt-3 mt-auto">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-gray-700">供应商列表</span>
        </div>

        {loading && <p className="text-xs text-gray-400">读取中...</p>}

        <div className="max-h-60 overflow-y-auto space-y-3 pr-1">
          {suppliers.map((s) => (
            <div key={s.id} className="border rounded-lg p-2 bg-gray-50 text-xs space-y-2">
              <div className="flex justify-between">
                <div>
                  <div className="font-semibold">
                    {s.shortName || s.name} {s.isActive ? "" : "（停用）"}
                  </div>
                  {s.warehouseName && (
                    <div className="text-[10px] text-gray-500">仓库：{s.warehouseName}</div>
                  )}
                  {s.warehouseAddr && (
                    <div className="text-[10px] text-gray-500">地址：{s.warehouseAddr}</div>
                  )}
                </div>
              </div>

              {/* 每个供应商下方：按品类设置 下浮点 + 利润覆盖 */}
              <div className="space-y-1">
                {Object.entries(PRODUCT_TYPES).map(([key, label]) => {
                  const rule = getRule(s.id, key);

                  // ⚠️ 这里不能在 map 里用 useState，会报错；
                  // 实际项目可以改为单独编辑弹窗或内联表单。
                  // 为了避免你复制报错，这一块先简化：只展示，不编辑。
                  return (
                    <div key={key} className="flex justify-between items-center">
                      <span className="text-[11px] text-gray-600">{label}</span>
                      <span className="text-[10px] text-gray-500">
                        下浮点：{rule?.discountRateOverride ?? "-"} / 利润要票：
                        {rule?.profitWithTaxOverride ?? "-"} / 不要票：
                        {rule?.profitWithoutTaxOverride ?? "-"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {suppliers.length === 0 && !loading && (
            <p className="text-xs text-gray-400">暂无供应商，请先在上方新增。</p>
          )}
        </div>
      </div>
    </div>
  );
}
