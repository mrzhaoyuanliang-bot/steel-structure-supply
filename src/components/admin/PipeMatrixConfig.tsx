// src/components/admin/PipeMatrixConfig.tsx
"use client";

import React, { useState, useEffect } from "react";
import { Edit, Trash2, RefreshCw, Plus, X, Calculator } from "lucide-react";
import { formatDateInShanghai } from "@/lib/date";

// === 1. 常量定义 (建议后续提取到单独文件) ===
const PRODUCT_CATALOG = [
  { code: "pipe_gi", label: "镀锌管" },
  { code: "square_rect_pipe", label: "方矩管" },
  { code: "pipe_welded", label: "焊管" },
  { code: "galvanized_square_rect_pipe", label: "镀锌方矩管" },
  { code: "spiral_weld_pipe", label: "螺旋焊管" },
];

const getProductName = (code: string) => {
  const p = PRODUCT_CATALOG.find((item) => item.code === code);
  return p ? p.label : code;
};

// === 2. 类型定义 ===
interface SavedConfigItem {
  id: number;
  productType: string;
  factory: string;
  warehouseName: string | null;
  discountRate: number | null;
  profitWithTax: number | null;
  profitWithoutTax: number | null;
  updatedAt: string;
}

interface MatrixRow {
  id: string; // 前端临时唯一ID
  spec: string; // 规格 (如 4分, 50*50)
  thickness: string; // 厚度 (字符串是为了输入体验)
  priceTax: string; // 含税价
}

export default function PipeMatrixConfig() {
  // === 3. 状态管理 ===

  // 核心表单字段
  const [productType, setProductType] = useState("pipe_gi");
  const [factory, setFactory] = useState("");
  const [warehouseName, setWarehouseName] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");

  // 财务字段
  const [discountRate, setDiscountRate] = useState("0.08");
  const [profitWithTax, setProfitWithTax] = useState("30");
  const [profitWithoutTax, setProfitWithoutTax] = useState("30");

  // 矩阵行数据
  const [matrixRows, setMatrixRows] = useState<MatrixRow[]>([]);

  // 底部列表与UI状态
  const [savedList, setSavedList] = useState<SavedConfigItem[]>([]);
  const [loading, setLoading] = useState(false); // 保存/加载详情的 loading
  const [listLoading, setListLoading] = useState(false); // 列表刷新的 loading
  const [isEditMode, setIsEditMode] = useState(false); // 是否处于编辑模式

  // 快调功能状态
  const [adjustValue, setAdjustValue] = useState("");

  // === 4. 初始化 ===
  useEffect(() => {
    fetchSavedList();
  }, []);

  // 生成唯一ID防止 key 冲突
  const generateId = () => {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  };

  // === 5. 核心逻辑功能 ===

  // --- 重置表单 (新增功能) ---
  const resetForm = () => {
    setFactory("");
    setWarehouseName("");
    setLatitude("");
    setLongitude("");
    setMatrixRows([]);
    // 利润和税点通常保留上次的值，方便连续录入，也可根据需求重置
    // setDiscountRate("0.08");

    setIsEditMode(false);
    setAdjustValue("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // --- API: 获取已保存列表 ---
  const fetchSavedList = async () => {
    setListLoading(true);
    try {
      const res = await fetch(`/api/admin/pipe-matrix?t=${Date.now()}`);
      const data = await res.json();
      if (data.ok) {
        setSavedList(data.list || []);
      }
    } catch (error) {
      console.error("加载列表失败", error);
    } finally {
      setListLoading(false);
    }
  };

  // --- API: 保存 / 更新 ---
  const handleSave = async () => {
    if (!factory.trim()) return alert("请填写厂家名称");
    if (matrixRows.length === 0) return alert("请至少添加一行价格数据");

    // 数据清洗
    const validRows = matrixRows.map((r) => ({
      spec: r.spec,
      thickness: parseFloat(r.thickness) || 0,
      priceTax: parseFloat(r.priceTax) || 0,
      priceNet: 0, // 后端可能自动计算
    }));

    // 简单校验
    if (validRows.some((r) => r.priceTax <= 0 || r.thickness <= 0)) {
      if (!confirm("存在价格或厚度为 0 的数据，确定要保存吗？")) return;
    }

    setLoading(true);
    try {
      const payload = {
        productType,
        factory: factory.trim(),
        warehouseName: warehouseName.trim(),
        latitude: parseFloat(latitude) || null,
        longitude: parseFloat(longitude) || null,
        discountRate: parseFloat(discountRate) || 0,
        profitWithTax: parseFloat(profitWithTax) || 0,
        profitWithoutTax: parseFloat(profitWithoutTax) || 0,
        rows: validRows,
      };

      const res = await fetch("/api/admin/pipe-matrix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await res.json();
      if (result.ok) {
        alert("✅ 保存成功！");
        fetchSavedList(); // 刷新列表
        resetForm(); // ⭐ 保存成功后自动清空表单
      } else {
        alert("保存失败: " + (result.error || "未知错误"));
      }
    } catch (error) {
      console.error(error);
      alert("网络请求失败");
    } finally {
      setLoading(false);
    }
  };

  // --- API: 加载详情到表单 ---
  const handleLoadItem = async (item: SavedConfigItem) => {
    if (
      matrixRows.length > 0 &&
      !confirm(`当前编辑内容将被覆盖，确定加载【${item.factory}】吗？`)
    ) {
      return;
    }

    setLoading(true);
    try {
      const url = `/api/admin/pipe-matrix?productType=${encodeURIComponent(item.productType)}&factory=${encodeURIComponent(item.factory)}`;
      const res = await fetch(url);
      const result = await res.json();

      if (result.ok && result.data) {
        const d = result.data;
        // 回填数据
        setProductType(d.productType || "pipe_gi");
        setFactory(d.factory || "");
        setWarehouseName(d.warehouseName || "");
        setLatitude(d.latitude ? String(d.latitude) : "");
        setLongitude(d.longitude ? String(d.longitude) : "");
        setDiscountRate(d.discountRate != null ? String(d.discountRate) : "0.08");
        setProfitWithTax(d.profitWithTax != null ? String(d.profitWithTax) : "30");
        setProfitWithoutTax(d.profitWithoutTax != null ? String(d.profitWithoutTax) : "30");

        if (d.rows && Array.isArray(d.rows)) {
          setMatrixRows(
            d.rows.map((r: Record<string, unknown>) => ({
              id: generateId(),
              spec: r.spec || r.specRaw || "",
              thickness: String(r.thickness),
              priceTax: String(r.priceTax),
            }))
          );
        } else {
          setMatrixRows([]);
        }

        setIsEditMode(true); // ⭐ 标记为编辑模式
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        alert("读取详情失败");
      }
    } catch (error) {
      console.error(error);
      alert("加载失败");
    } finally {
      setLoading(false);
    }
  };

  // --- API: 删除配置 ---
  const handleDeleteItem = async (item: SavedConfigItem) => {
    if (!confirm(`确定要删除【${item.factory}】的配置吗？此操作不可恢复。`)) return;

    try {
      const url = `/api/admin/pipe-matrix?productType=${encodeURIComponent(item.productType)}&factory=${encodeURIComponent(item.factory)}`;
      const res = await fetch(url, { method: "DELETE" });
      const data = await res.json();
      if (data.ok) {
        fetchSavedList();
      } else {
        alert("删除失败: " + data.error);
      }
    } catch {
      alert("网络错误");
    }
  };

  // --- 矩阵操作：增删改 ---
  const addRow = () => {
    setMatrixRows([...matrixRows, { id: generateId(), spec: "", thickness: "", priceTax: "" }]);
  };

  const updateRow = (id: string, field: keyof MatrixRow, value: string) => {
    setMatrixRows((prev) => prev.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  };

  const removeRow = (id: string) => {
    setMatrixRows((prev) => prev.filter((row) => row.id !== id));
  };

  // --- 今日快调：批量修改价格 ---
  const handleQuickAdjust = () => {
    const val = parseFloat(adjustValue);
    if (isNaN(val) || val === 0) return alert("请输入有效的调整金额");

    setMatrixRows((prev) =>
      prev.map((row) => {
        const currentPrice = parseFloat(row.priceTax);
        if (isNaN(currentPrice)) return row; // 没填价格的不动
        return {
          ...row,
          priceTax: (currentPrice + val).toString(), // 保留字符串格式
        };
      })
    );

    alert(`已将所有价格 ${val > 0 ? "上调" : "下调"} ${Math.abs(val)} 元`);
  };

  // === 6. 渲染 UI ===
  return (
    <div className="space-y-8">
      {/* === 上半部分：编辑表单 === */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 relative transition-all">
        {/* Loading 遮罩 */}
        {loading && (
          <div className="absolute inset-0 bg-white/70 z-20 flex items-center justify-center rounded-xl cursor-wait">
            <div className="flex items-center gap-2 text-blue-600 font-medium">
              <RefreshCw className="animate-spin w-5 h-5" /> 正在处理...
            </div>
          </div>
        )}

        {/* 标题栏 */}
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold flex items-center gap-2 text-gray-800">
            <span
              className={`w-1 h-6 rounded-full ${isEditMode ? "bg-orange-500" : "bg-blue-600"}`}
            ></span>
            {isEditMode ? `正在编辑：${factory}` : "新建价格矩阵"}
          </h2>
          {isEditMode && (
            <span className="bg-orange-50 text-orange-600 px-3 py-1 rounded-full text-xs border border-orange-100">
              编辑模式
            </span>
          )}
        </div>

        {/* 表单第一行：品类与厂家 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">选择品类</label>
            <select
              value={productType}
              onChange={(e) => setProductType(e.target.value)}
              className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            >
              {PRODUCT_CATALOG.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.label} ({p.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              厂家名称 <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={factory}
              onChange={(e) => setFactory(e.target.value)}
              placeholder="如：源泰德润"
              className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
        </div>

        {/* 表单第二行：财务配置 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6 bg-gray-50 p-4 rounded-lg border border-gray-100">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              税点下浮 (0.08=8个点)
            </label>
            <input
              type="number"
              step="0.01"
              value={discountRate}
              onChange={(e) => setDiscountRate(e.target.value)}
              className="w-full p-2 border border-gray-300 rounded focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">含税利润 (元/吨)</label>
            <input
              type="number"
              value={profitWithTax}
              onChange={(e) => setProfitWithTax(e.target.value)}
              className="w-full p-2 border border-gray-300 rounded focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              不含税利润 (元/吨)
            </label>
            <input
              type="number"
              value={profitWithoutTax}
              onChange={(e) => setProfitWithoutTax(e.target.value)}
              className="w-full p-2 border border-gray-300 rounded focus:border-blue-500 outline-none"
            />
          </div>
        </div>

        {/* 表单第三行：位置信息 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">仓库名称</label>
            <input
              type="text"
              value={warehouseName}
              onChange={(e) => setWarehouseName(e.target.value)}
              placeholder="如：大邱庄库"
              className="w-full p-2.5 border border-gray-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">纬度 (Lat)</label>
            <input
              type="number"
              step="0.000001"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              className="w-full p-2.5 border border-gray-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">经度 (Lng)</label>
            <input
              type="number"
              step="0.000001"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              className="w-full p-2.5 border border-gray-300 rounded-lg"
            />
          </div>
        </div>

        {/* 矩阵录入区域 */}
        <div className="mb-8">
          <div className="flex flex-wrap justify-between items-center mb-4 gap-4">
            <h3 className="font-bold text-gray-800 flex items-center gap-2">
              价格明细
              <span className="text-xs font-normal text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                共 {matrixRows.length} 行
              </span>
            </h3>

            {/* 今日快调工具栏 */}
            <div className="flex items-center gap-2 bg-orange-50 px-3 py-1.5 rounded-lg border border-orange-100">
              <span className="text-xs font-bold text-orange-600 flex items-center gap-1">
                <Calculator className="w-3 h-3" /> 今日快调:
              </span>
              <input
                type="number"
                placeholder="+/- 元"
                className="w-20 text-xs p-1 border rounded text-center"
                value={adjustValue}
                onChange={(e) => setAdjustValue(e.target.value)}
              />
              <button
                onClick={handleQuickAdjust}
                className="text-xs bg-orange-500 text-white px-3 py-1 rounded hover:bg-orange-600 transition"
              >
                应用
              </button>
            </div>

            <button
              onClick={addRow}
              className="bg-blue-50 text-blue-600 px-4 py-2 rounded-lg hover:bg-blue-100 transition text-sm font-medium flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> 添加一行
            </button>
          </div>

          <div className="border rounded-lg overflow-hidden bg-white">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-100 text-gray-600 uppercase font-semibold">
                <tr>
                  <th className="px-4 py-3 w-1/3">规格 (如: 4分)</th>
                  <th className="px-4 py-3 w-1/4">厚度 (mm)</th>
                  <th className="px-4 py-3 w-1/4">含税单价 (元)</th>
                  <th className="px-4 py-3 text-center">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {matrixRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center py-10 text-gray-400">
                      暂无数据，请点击右上角添加
                    </td>
                  </tr>
                ) : (
                  matrixRows.map((row) => (
                    <tr key={row.id} className="hover:bg-gray-50 transition-colors">
                      <td className="p-2">
                        <input
                          type="text"
                          value={row.spec}
                          onChange={(e) => updateRow(row.id, "spec", e.target.value)}
                          placeholder="输入规格"
                          className="w-full p-2 border border-gray-200 rounded focus:border-blue-500 outline-none"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          step="0.1"
                          value={row.thickness}
                          onChange={(e) => updateRow(row.id, "thickness", e.target.value)}
                          placeholder="0.0"
                          className="w-full p-2 border border-gray-200 rounded focus:border-blue-500 outline-none"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          value={row.priceTax}
                          onChange={(e) => updateRow(row.id, "priceTax", e.target.value)}
                          placeholder="0"
                          className="w-full p-2 border border-gray-200 rounded focus:border-blue-500 outline-none font-medium text-gray-900 bg-gray-50 focus:bg-white"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <button
                          onClick={() => removeRow(row.id)}
                          className="text-gray-400 hover:text-red-500 p-2 rounded-full hover:bg-red-50 transition-all"
                          title="删除"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* 底部操作按钮栏 */}
        <div className="flex justify-end gap-4 mt-8 border-t pt-6">
          {/* ⭐ 取消/重置按钮 */}
          <button
            onClick={resetForm}
            className="px-6 py-2.5 rounded-lg border border-gray-300 text-gray-600 font-medium hover:bg-gray-50 hover:text-gray-800 transition-all flex items-center gap-2"
          >
            {isEditMode ? "取消编辑" : "清空重置"}
          </button>

          {/* 保存按钮 */}
          <button
            onClick={handleSave}
            disabled={loading}
            className={`px-8 py-2.5 rounded-lg text-white font-medium shadow-md transition-all flex items-center gap-2 ${
              loading
                ? "bg-gray-400 cursor-not-allowed"
                : isEditMode
                  ? "bg-orange-500 hover:bg-orange-600 hover:shadow-lg"
                  : "bg-blue-600 hover:bg-blue-700 hover:shadow-lg"
            }`}
          >
            {loading ? "处理中..." : isEditMode ? "更新配置" : "保存新配置"}
          </button>
        </div>
      </div>

      {/* === 下半部分：已保存列表 === */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-lg font-bold text-gray-800">已配置厂家列表</h3>
          <button
            onClick={fetchSavedList}
            disabled={listLoading}
            className="text-sm text-blue-500 hover:text-blue-700 hover:underline flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${listLoading ? "animate-spin" : ""}`} />
            刷新列表
          </button>
        </div>

        {savedList.length === 0 ? (
          <div className="text-center text-gray-400 py-10 bg-gray-50 rounded-lg border border-dashed border-gray-200">
            暂无配置数据
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {savedList.map((item) => (
              <div
                key={item.id}
                className="group border border-gray-200 rounded-lg p-5 hover:shadow-md transition-all bg-white flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    <span className="font-bold text-lg text-gray-800">
                      {getProductName(item.productType)}
                    </span>
                    <span className="bg-blue-50 text-blue-700 text-xs px-2.5 py-1 rounded-full border border-blue-100">
                      {item.factory}
                    </span>
                  </div>
                  <div className="text-sm text-gray-500 flex flex-wrap gap-x-6 gap-y-1">
                    <span>
                      税点: <b className="text-gray-700">{item.discountRate ?? "-"}</b>
                    </span>
                    <span>
                      含税利润: <b className="text-gray-700">{item.profitWithTax ?? "-"}</b>
                    </span>
                    <span className="text-xs text-gray-400">
                      ({formatDateInShanghai(item.updatedAt)})
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => handleLoadItem(item)}
                    className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 border border-blue-100 rounded-lg hover:bg-blue-100 hover:border-blue-200 transition-all active:scale-95"
                  >
                    <Edit className="w-4 h-4" />
                    <span className="text-sm">编辑</span>
                  </button>
                  <button
                    onClick={() => handleDeleteItem(item)}
                    className="flex items-center justify-center gap-2 px-3 py-2 text-gray-400 border border-gray-200 rounded-lg hover:bg-red-50 hover:text-red-600 hover:border-red-100 transition-all active:scale-95"
                    title="删除"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
