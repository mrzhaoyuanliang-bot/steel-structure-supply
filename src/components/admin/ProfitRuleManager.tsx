"use client";

import { useEffect, useState } from "react";
import { Save, RefreshCw } from "lucide-react";

const PRODUCT_TYPES = {
  strip_hot: "热轧带钢",
  strip_gi: "镀锌带钢",
  coil_gi: "镀锌卷",
  coil_ppgi: "彩涂卷",
} as const;

// 让 TS 知道有哪些 key
type ProductTypeKey = keyof typeof PRODUCT_TYPES;

export default function ProfitRuleManager() {
  // ⭐ 利润字段改成 number，彻底修复红线
  const [form, setForm] = useState<{
    productType: string;
    profitWithTax: number;
    profitWithoutTax: number;
  }>({
    productType: "strip_hot",
    profitWithTax: 0,
    profitWithoutTax: 0,
  });

  const [list, setList] = useState<
    {
      id: number;
      productType: ProductTypeKey;
      profitWithTax: number;
      profitWithoutTax: number;
      updatedAt?: string;
    }[]
  >([]);

  const fetchData = async () => {
    const res = await fetch("/api/admin/profit-rules");
    const json = await res.json();
    if (json.ok) setList(json.items);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSave = async () => {
    await fetch("/api/admin/profit-rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });

    fetchData();
  };

  return (
    <div className="mt-6 p-4 border rounded-xl bg-white shadow-sm">
      <div className="flex justify-between items-center mb-2">
        <h3 className="text-sm font-semibold">利润设置（按品类）</h3>
        <button onClick={fetchData} className="text-xs flex items-center gap-1 text-gray-500">
          <RefreshCw className="w-3 h-3" /> 刷新
        </button>
      </div>

      {/* 输入区 */}
      <div className="grid grid-cols-3 gap-2 items-end">
        <div>
          <label className="text-xs text-gray-500">品类</label>
          <select
            className="w-full border rounded-lg px-2 py-1.5 text-xs"
            value={form.productType}
            onChange={(e) => setForm({ ...form, productType: e.target.value })}
          >
            {Object.entries(PRODUCT_TYPES).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-xs text-gray-500">要票利润（元/吨）</label>
          <input
            type="number"
            placeholder="如 80"
            className="w-full border rounded-lg px-2 py-1.5 text-xs"
            value={form.profitWithTax}
            onChange={(e) => setForm({ ...form, profitWithTax: Number(e.target.value) })}
          />
        </div>

        <div>
          <label className="text-xs text-gray-500">不要票利润（元/吨）</label>
          <input
            type="number"
            placeholder="如 60"
            className="w-full border rounded-lg px-2 py-1.5 text-xs"
            value={form.profitWithoutTax}
            onChange={(e) => setForm({ ...form, profitWithoutTax: Number(e.target.value) })}
          />
        </div>
      </div>

      <button
        onClick={handleSave}
        className="mt-3 w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs py-2 rounded-lg flex items-center justify-center gap-1"
      >
        <Save className="w-4 h-4" /> 保存利润
      </button>

      {/* 显示列表 */}
      <div className="mt-4 space-y-2">
        {list.map((item) => (
          <div key={item.id} className="text-xs p-2 bg-gray-50 border rounded-lg">
            <div className="flex justify-between">
              <span>{PRODUCT_TYPES[item.productType]}</span>
              <span className="text-gray-400">{item.updatedAt?.slice(0, 10)}</span>
            </div>
            <div className="mt-1 text-gray-600">
              要票：{item.profitWithTax} 元/吨 → 不要票：{item.profitWithoutTax} 元/吨
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
