"use client";

// src/components/admin/SteelProfileMatrixCard.tsx
import { useEffect, useState, useRef } from "react";
import { Save, RefreshCw, Plus, Trash2, MapPin } from "lucide-react";
import MapPicker from "@/components/common/MapPicker";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";
import SteelMatrixList from "./SteelMatrixList";

const STEEL_PROFILE_CODES = new Set([
  "angle_steel",
  "u_steel",
  "i_beam",
  "i_beam_gi",
  "h_steel",
  "flat_bar",
  "flat_hot_steel",
  "flat_gi_steel",
  "round_steel",
  "round_gi_steel",
  "angle_steel_gi",
  "u_steel_gi",
]);

const STEEL_PRODUCTS = PRODUCT_CATALOG.filter(
  (p) => p.category === "型钢" && STEEL_PROFILE_CODES.has(p.code)
);
const COMMON_STEEL_MATERIALS = ["Q195", "Q215B", "Q235B", "Q355B", "SS400", "DX51D"];

type SteelRow = {
  id?: number;
  spec: string;
  material?: string;
  pack?: string;
  weightPerMeter: string;
  priceTax: string;
};

function normalizeMaterial(value: string) {
  return value.trim().toUpperCase();
}

function normalizePack(value: string) {
  return value.trim();
}

function inferWeightPerMeter(spec: string, profileType?: string): string {
  const s = String(spec || "")
    .replace(/[－—–~～]/g, "-")
    .replace(/\s+/g, "");
  if (!s) return "";

  const nums = Array.from(s.matchAll(/(\d+(?:\.\d+)?)/g)).map((m) => Number(m[1]));
  const isRoundSteel = profileType === "round_steel" || profileType === "round_gi_steel";
  if (isRoundSteel && nums.length === 1 && Number.isFinite(nums[0]) && nums[0] > 0) {
    const diameter = nums[0];
    const area = (Math.PI * diameter * diameter) / 4;
    return String(Number((area * 0.00785).toFixed(3)));
  }
  if (nums.length === 2 && Number.isFinite(nums[0]) && Number.isFinite(nums[1])) {
    const a = nums[0];
    const b = nums[1];
    const t = Math.min(a, b);
    const w = Math.max(a, b);
    return String(Number((w * t * 0.00785).toFixed(3)));
  }

  const matches = Array.from(s.matchAll(/(\d+(?:\.\d+)?)\-(\d+(?:\.\d+)?)/g));
  if (!matches.length) return "";

  const last = matches[matches.length - 1];
  const a = Number(last[1]);
  const b = Number(last[2]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return "";

  return String(Number(((a + b) / 2).toFixed(3)));
}

export default function SteelProfileMatrixCard() {
  type MatrixParamField =
    | "factory"
    | "warehouseName"
    | "latitude"
    | "longitude"
    | "discountRate"
    | "profitWithTax"
    | "profitWithoutTax"
    | "includeTax";

  const [profileType, setProfileType] = useState<string>(STEEL_PRODUCTS[0].code);
  const [factory, setFactory] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [warehouseName, setWarehouseName] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");

  const [discountRate, setDiscountRate] = useState("0.08");
  const [profitWithTax, setProfitWithTax] = useState("60");
  const [profitWithoutTax, setProfitWithoutTax] = useState("40");

  // ⭐ 新增：含税状态
  const [includeTax, setIncludeTax] = useState(true);

  const [rows, setRows] = useState<SteelRow[]>([]);
  const [newSpec, setNewSpec] = useState("");
  const [newMaterial, setNewMaterial] = useState("");
  const [newPack, setNewPack] = useState("");
  const [newWeight, setNewWeight] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [delta, setDelta] = useState("");

  const [loading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false); // 标记编辑模式
  const [draftBatchId, setDraftBatchId] = useState<string | null>(null);
  const [parameterSourceLabel, setParameterSourceLabel] = useState("手工填写");
  const [manualFields, setManualFields] = useState<MatrixParamField[]>([]);

  const [urlBatchId, setUrlBatchId] = useState<string | null>(null);
  const listRef = useRef<{ refreshList?: () => void } | null>(null);

  useEffect(() => {
    setUrlBatchId(new URLSearchParams(window.location.search).get("batchId"));
  }, []);

  useEffect(() => {
    setMessage(null);
    setDelta("");
  }, [profileType]);

  // 重置表单
  const resetForm = () => {
    setFactory("");
    setSourceName("");
    setWarehouseName("");
    setLatitude("");
    setLongitude("");
    setRows([]);
    setNewMaterial("");
    setNewPack("");
    setDelta("");
    setIncludeTax(true);
    setIsEditMode(false);
    setDraftBatchId(null);
    setParameterSourceLabel("手工填写");
    setManualFields([]);
    setMessage(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const markFieldManual = (field: MatrixParamField) => {
    setManualFields((prev) => (prev.includes(field) ? prev : [...prev, field]));
  };

  const handleProfileChange = (val: string) => {
    setProfileType(val);
    resetForm();
  };

  const applyLoadedConfig = (data: unknown, requireConfirm = true) => {
    const record = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
    if (
      requireConfirm &&
      !confirm(`当前编辑内容将被覆盖，确定加载【${record.factory || ""}】吗？`)
    ) {
      return;
    }

    if (record.productType || record.profileType) {
      setProfileType(String(record.productType || record.profileType));
    }
    setFactory(String(record.factory || ""));
    setSourceName(String(record.sourceName || ""));
    setWarehouseName(String(record.warehouseName || ""));
    if (record.latitude) setLatitude(String(record.latitude));
    if (record.longitude) setLongitude(String(record.longitude));

    if (record.discountRate !== undefined) setDiscountRate(String(record.discountRate));
    if (record.profitWithTax !== undefined) setProfitWithTax(String(record.profitWithTax));
    if (record.profitWithoutTax !== undefined) setProfitWithoutTax(String(record.profitWithoutTax));

    // ⭐ 回显含税状态
    setIncludeTax(record.includeTax !== false);
    setDraftBatchId(record.draftBatchId ? String(record.draftBatchId) : null);
    setParameterSourceLabel(String(record.parameterSourceLabel || "手工填写"));
    setManualFields([]);

    let targetRows: SteelRow[] = [];
    if (record.rows && Array.isArray(record.rows) && record.rows.length > 0) {
      targetRows = record.rows.map((r: Record<string, unknown>, idx: number) => ({
        id: (r.id as number | undefined) || Date.now() + idx,
        spec: String(r.spec || ""),
        material: String(r.material || ""),
        pack: String(r.pack || ""),
        weightPerMeter: String(r.weightPerMeter || ""),
        priceTax: String(r.priceTax || ""),
      }));
    } else if (record.items && Array.isArray(record.items) && record.items.length > 0) {
      targetRows = record.items.map((i: Record<string, unknown>) => ({
        id: i.id as number | undefined,
        spec: String(i.spec || ""),
        material: String(i.material || ""),
        pack: String(i.pack || ""),
        weightPerMeter: String(i.weightPerMeter || ""),
        priceTax: String(i.priceTax || ""),
      }));
    }

    if (targetRows.length > 0) {
      setRows(targetRows);
      setIsEditMode(true);
      setMessage(`✅ 已加载【${String(record.factory || "未知厂家")}】配置`);
    } else {
      setRows([]);
      setMessage(`⚠️ 加载成功，但该记录没有价格明细`);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleLoadConfig = (data: unknown) => {
    applyLoadedConfig(data, true);
  };

  useEffect(() => {
    if (!urlBatchId || draftBatchId === urlBatchId) return;
    let cancelled = false;
    async function loadDraftFromUrl() {
      try {
        const res = await fetch(
          `/api/admin/steel-profile?batchId=${encodeURIComponent(urlBatchId)}`
        );
        const result = await res.json();
        if (!cancelled && result.ok) {
          applyLoadedConfig(result, false);
        } else if (!cancelled) {
          setMessage("⚠️ 读取型钢草稿失败: " + (result.error || "未知错误"));
        }
      } catch {
        if (!cancelled) setMessage("⚠️ 读取型钢草稿失败");
      }
    }
    loadDraftFromUrl();
    return () => {
      cancelled = true;
    };
  }, [urlBatchId, draftBatchId]);

  const handleAddRow = () => {
    if (!newSpec) return setMessage("⚠️ 规格不能为空");
    if (!newPrice) return setMessage("⚠️ 价格不能为空");
    const inferredWeight = newWeight || inferWeightPerMeter(newSpec, profileType);
    const newRow: SteelRow = {
      spec: newSpec,
      material: normalizeMaterial(newMaterial),
      pack: normalizePack(newPack),
      weightPerMeter: inferredWeight,
      priceTax: newPrice,
    };
    setRows([newRow, ...rows]);
    setNewSpec("");
    setNewMaterial("");
    setNewPack("");
    setNewWeight("");
    setNewPrice("");
    setMessage(null);
  };

  const handleRemoveRow = (index: number) => {
    const next = [...rows];
    next.splice(index, 1);
    setRows(next);
  };

  const handleRowChange = (index: number, field: keyof SteelRow, val: string) => {
    const next = [...rows];
    next[index] = { ...next[index], [field]: val };
    setRows(next);
  };

  const applyDelta = () => {
    const d = parseFloat(delta);
    if (isNaN(d) || d === 0) return;
    const nextRows = rows.map((row) => ({
      ...row,
      priceTax: String((parseFloat(row.priceTax) || 0) + d),
    }));
    setRows(nextRows);
    setMessage(`✅ 已应用 ${d}`);
  };

  const handleSave = async () => {
    if (!factory) return setMessage("⚠️ 请填写厂家名称");
    if (rows.length === 0) return setMessage("⚠️ 请至少添加一行数据");

    setSaving(true);
    setMessage(null);

    try {
      const payload = {
        profileType,
        factory,
        sourceName: sourceName.trim() || null,
        warehouseName,
        latitude: latitude ? Number(latitude) : null,
        longitude: longitude ? Number(longitude) : null,
        discountRate: Number(discountRate),
        profitWithTax: Number(profitWithTax),
        profitWithoutTax: Number(profitWithoutTax),
        includeTax, // ⭐ 传给后端
        draftBatchId,
        rows: rows.map((r) => ({
          spec: r.spec,
          material: normalizeMaterial(r.material || "") || null,
          pack: normalizePack(r.pack || "") || null,
          weightPerMeter: r.weightPerMeter === "" ? null : Number(r.weightPerMeter),
          priceTax: Number(r.priceTax),
        })),
      };

      const res = await fetch("/api/admin/steel-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!data.ok) throw new Error(data.error);

      alert("✅ 保存成功！");
      listRef.current?.refreshList?.();
      if (draftBatchId) {
        resetForm();
      }
    } catch (e: unknown) {
      console.error(e);
      setMessage(`❌ 保存失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "h-8 w-full rounded-md border border-gray-300 px-2 py-1 text-xs shadow-sm focus:border-blue-500 outline-none";
  const labelClass = "mb-1 block text-xs font-medium text-gray-500";

  return (
    <>
      <MapPicker
        visible={showMap}
        onClose={() => setShowMap(false)}
        onSelect={(lat, lng) => {
          setLatitude(String(lat));
          setLongitude(String(lng));
          markFieldManual("latitude");
          markFieldManual("longitude");
        }}
        onAddressChange={(addr) => !warehouseName && setWarehouseName(addr)}
      />

      <div className="space-y-5 rounded-xl border bg-white p-5 shadow-sm">
        {/* 顶部标题 */}
        <div className="flex justify-between border-b pb-3">
          <div>
            <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
              <span
                className={`h-4 w-1 rounded-full ${isEditMode ? "bg-orange-500" : "bg-orange-500"}`}
              ></span>
              {isEditMode ? `正在编辑：${factory}` : "型钢价格矩阵"}
            </h3>
            {sourceName && sourceName !== factory && (
              <p className="mt-1 text-xs text-gray-500">来源名称：{sourceName}</p>
            )}
            <p className="mt-1 text-xs text-gray-500">
              参数来源：{parameterSourceLabel}
              {manualFields.length ? ` ｜ 手工修改 ${manualFields.length} 项` : ""}
            </p>
          </div>
          <button
            onClick={resetForm}
            className="flex items-center gap-1 text-xs text-gray-500 hover:text-blue-600"
          >
            <RefreshCw className="w-3.5 h-3.5" /> {isEditMode ? "取消编辑" : "重置 / 清空"}
          </button>
        </div>

        {/* 基础信息 */}
        <div className="grid grid-cols-1 md:grid-cols-4 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-2">
            <label className={labelClass}>品类</label>
            <select
              className={inputClass}
              value={profileType}
              onChange={(e) => handleProfileChange(e.target.value)}
            >
              {STEEL_PRODUCTS.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className={labelClass}>厂家</label>
            <input
              className={inputClass}
              value={factory}
              onChange={(e) => {
                setFactory(e.target.value);
                markFieldManual("factory");
              }}
              placeholder="如：唐山大钢"
            />
          </div>
          <div className="lg:col-span-3">
            <label className={labelClass}>仓库</label>
            <input
              className={inputClass}
              value={warehouseName}
              onChange={(e) => {
                setWarehouseName(e.target.value);
                markFieldManual("warehouseName");
              }}
              placeholder="如：大邱庄库"
            />
          </div>
          <div className="lg:col-span-5">
            <label className={labelClass}>坐标</label>
            <div className="flex gap-2">
              <input
                className={inputClass}
                placeholder="纬度"
                value={latitude}
                onChange={(e) => {
                  setLatitude(e.target.value);
                  markFieldManual("latitude");
                }}
              />
              <input
                className={inputClass}
                placeholder="经度"
                value={longitude}
                onChange={(e) => {
                  setLongitude(e.target.value);
                  markFieldManual("longitude");
                }}
              />
              <button
                onClick={() => setShowMap(true)}
                className="whitespace-nowrap px-2 text-xs bg-purple-50 text-purple-600 rounded hover:bg-purple-100 border border-purple-100"
              >
                <MapPin className="inline w-3 h-3" /> 选点
              </button>
            </div>
          </div>
        </div>

        {/* 利润与含税 */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-gray-50 p-3 rounded border border-gray-100">
          <div>
            <label className="text-xs text-gray-500">税点下浮</label>
            <input
              className={inputClass}
              value={discountRate}
              onChange={(e) => {
                setDiscountRate(e.target.value);
                markFieldManual("discountRate");
              }}
            />
          </div>
          <div>
            <label className="text-xs text-gray-500">含税利</label>
            <input
              type="number"
              className={inputClass}
              value={profitWithTax}
              onChange={(e) => {
                setProfitWithTax(e.target.value);
                markFieldManual("profitWithTax");
              }}
            />
          </div>
          <div>
            <label className="text-xs text-gray-500">不含税利</label>
            <input
              type="number"
              className={inputClass}
              value={profitWithoutTax}
              onChange={(e) => {
                setProfitWithoutTax(e.target.value);
                markFieldManual("profitWithoutTax");
              }}
            />
          </div>

          {/* ⭐ 进价含税勾选框 */}
          <div className="flex items-center h-full pt-4">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <div
                className={`w-4 h-4 border rounded flex items-center justify-center transition-colors ${includeTax ? "bg-orange-600 border-orange-600" : "bg-white border-gray-300"}`}
              >
                {includeTax && (
                  <svg
                    className="w-3 h-3 text-white"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={3}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                )}
              </div>
              <input
                type="checkbox"
                className="hidden"
                checked={includeTax}
                onChange={(e) => {
                  setIncludeTax(e.target.checked);
                  markFieldManual("includeTax");
                }}
              />
              <span className="text-xs font-medium text-gray-700">进价已含税</span>
            </label>
          </div>
        </div>

        {/* 快捷操作 */}
        <div className="flex flex-wrap gap-4 items-end bg-orange-50/50 p-3 rounded border border-orange-100">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-orange-600">⚡ 今日快调：</span>
            <input
              className="w-16 h-7 border rounded text-center text-xs"
              placeholder="+/-"
              value={delta}
              onChange={(e) => setDelta(e.target.value)}
            />
            <button
              onClick={applyDelta}
              className="px-3 py-1 bg-orange-100 text-orange-700 text-xs rounded hover:bg-orange-200 border border-orange-200"
            >
              应用
            </button>
          </div>
          <div className="flex-1"></div>
          <div className="flex gap-2 items-center">
            <input
              className="w-24 h-8 border rounded px-2 text-xs"
              placeholder="规格 (如 2.5#*4.5-5)"
              value={newSpec}
              onChange={(e) => {
                const val = e.target.value;
                setNewSpec(val);
                if (!newWeight) setNewWeight(inferWeightPerMeter(val, profileType));
              }}
            />
            <input
              list="steel-material-options"
              className="w-20 h-8 border rounded px-2 text-xs"
              placeholder="材质"
              value={newMaterial}
              onChange={(e) => setNewMaterial(e.target.value)}
            />
            <input
              className="w-24 h-8 border rounded px-2 text-xs"
              placeholder="支/件"
              value={newPack}
              onChange={(e) => setNewPack(e.target.value)}
            />
            <input
              className="w-20 h-8 border rounded px-2 text-xs"
              placeholder="支重可空"
              type="number"
              value={newWeight}
              onChange={(e) => setNewWeight(e.target.value)}
            />
            <input
              className="w-20 h-8 border rounded px-2 text-xs"
              placeholder="含税价"
              type="number"
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
            />
            <button
              onClick={handleAddRow}
              className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> 添加
            </button>
          </div>
        </div>

        {/* 表格 */}
        <div className="overflow-x-auto border rounded shadow-sm max-h-[500px]">
          <table className="min-w-full text-xs">
            <thead className="bg-gray-100 text-gray-700 sticky top-0 z-10">
              <tr>
                <th className="px-4 py-2 text-left border-b w-[32%]">规格 (可填范围)</th>
                <th className="px-4 py-2 text-left border-b w-[18%]">材质</th>
                <th className="px-4 py-2 text-left border-b w-[16%]">支/件</th>
                <th className="px-4 py-2 text-left border-b w-[18%]">参考支重 (kg/m)</th>
                <th className="px-4 py-2 text-left border-b w-[16%]">含税价 (元/吨)</th>
                <th className="px-4 py-2 text-center border-b w-16">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-gray-400">
                    暂无数据，请在上方添加
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr key={idx} className="group hover:bg-blue-50/50">
                    <td className="px-2 py-1">
                      <input
                        className="w-full bg-transparent border-b border-transparent focus:border-blue-300 outline-none py-1 px-2"
                        value={row.spec}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRows((prev) => {
                            const next = [...prev];
                            const current = next[idx] || row;
                            next[idx] = {
                              ...current,
                              spec: val,
                              weightPerMeter:
                                current.weightPerMeter || inferWeightPerMeter(val, profileType),
                            };
                            return next;
                          });
                        }}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <input
                        list="steel-material-options"
                        className="w-full bg-transparent border-b border-transparent focus:border-blue-300 outline-none py-1 px-2"
                        value={row.material || ""}
                        onChange={(e) =>
                          handleRowChange(idx, "material", normalizeMaterial(e.target.value))
                        }
                      />
                    </td>
                    <td className="px-2 py-1">
                      <input
                        className="w-full bg-transparent border-b border-transparent focus:border-blue-300 outline-none py-1 px-2"
                        value={row.pack || ""}
                        onChange={(e) => handleRowChange(idx, "pack", e.target.value)}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <input
                        type="number"
                        className="w-full bg-transparent border-b border-transparent focus:border-blue-300 outline-none py-1 px-2"
                        value={row.weightPerMeter}
                        onChange={(e) => handleRowChange(idx, "weightPerMeter", e.target.value)}
                      />
                    </td>
                    <td className="px-2 py-1">
                      <input
                        type="number"
                        className="w-full bg-transparent border-b border-transparent focus:border-blue-300 outline-none py-1 px-2 font-medium text-gray-900"
                        value={row.priceTax}
                        onChange={(e) => handleRowChange(idx, "priceTax", e.target.value)}
                      />
                    </td>
                    <td className="text-center px-2">
                      <button
                        onClick={() => handleRemoveRow(idx)}
                        className="text-gray-300 hover:text-red-500 p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* 底部按钮 */}
        <div className="flex justify-between items-center pt-2 border-t mt-4">
          <div className="text-xs">
            {message && (
              <span
                className={`font-medium ${message.includes("失败") ? "text-red-600" : "text-emerald-600"}`}
              >
                {message}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {loading && <span className="text-xs text-gray-400 animate-pulse">正在加载...</span>}
            <button
              onClick={resetForm}
              className="px-5 py-2.5 rounded-lg border border-gray-300 text-gray-600 text-sm font-medium hover:bg-gray-50 transition"
            >
              {isEditMode ? "取消编辑" : "清空"}
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className={`flex items-center gap-2 px-6 py-2.5 rounded text-white text-sm font-medium shadow ${saving ? "bg-orange-300 cursor-not-allowed" : "bg-orange-600 hover:bg-orange-700 hover:shadow-lg"}`}
            >
              <Save className="w-4 h-4" />{" "}
              {saving ? "保存中..." : draftBatchId ? "审核并入库" : "保存型钢矩阵"}
            </button>
          </div>
        </div>

        <SteelMatrixList ref={listRef} onLoad={handleLoadConfig} />
      </div>
      <datalist id="steel-material-options">
        {COMMON_STEEL_MATERIALS.map((material) => (
          <option key={material} value={material} />
        ))}
      </datalist>
    </>
  );
}
