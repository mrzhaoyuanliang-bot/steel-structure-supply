// src/components/admin/price-rules/PriceRuleManager.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Layers, Table2, Palette, Sparkles, Pencil, X, ChevronDown } from "lucide-react";
import { toast } from "react-hot-toast";
import RuleForm from "./RuleForm";
import { MATRIX_RULE_PRODUCTS } from "@/lib/productCatalog";

/* label 映射 */
const RULE_LABEL_MAP: Record<string, string> = {
  thickness: "厚度",
  width: "宽度",
  material: "材质",
  zinc: "锌层",
  color: "颜色",
  usage: "用途",
  model: "型号",
};

/* 排序权重 */
const RULE_ORDER: Record<string, number> = {
  thickness: 1,
  width: 2,
  material: 3,
  model: 3.5,
  zinc: 4,
  color: 5,
  usage: 6,
};

/* 图标映射 */
const ICON_MAP: Record<string, typeof Layers> = {
  thickness: Layers,
  width: Table2,
  material: Palette,
  zinc: Sparkles,
  color: Palette,
  usage: Layers,
  model: Layers,
};

/* 分组规则 */
function groupRules(rules: unknown[]) {
  const groups: Record<string, Record<string, unknown>[]> = {};
  rules.forEach((r) => {
    const rule = r as Record<string, unknown>;
    const key = String(rule.ruleType || "custom");
    if (!groups[key]) groups[key] = [];
    groups[key].push(rule);
  });
  Object.keys(groups).forEach((key) => {
    groups[key] = groups[key].sort((a, b) =>
      String(a.condition || "").localeCompare(String(b.condition || ""))
    );
  });
  return groups;
}

function toStr(v: unknown) {
  return (v ?? "").toString().trim();
}

/** ✅ 右侧来源："" = 通用；其它=厂家名 */
function normalizeSourceKey(v: unknown) {
  const s = toStr(v);
  return s;
}

export default function PriceRuleManager() {
  const baseProducts = MATRIX_RULE_PRODUCTS;

  const [productType, setProductType] = useState(baseProducts[0]?.code || "");
  const [sourceKey, setSourceKey] = useState<string>(""); // ""=通用；"天钢"=专属
  const [sourceOptions, setSourceOptions] = useState<string[]>([]);
  const [sourceMenuOpen, setSourceMenuOpen] = useState(false);
  const sourceMenuRef = useRef<HTMLDivElement | null>(null);

  const [rules, setRules] = useState<unknown[]>([]);
  const [editingRule, setEditingRule] = useState<unknown | null>(null);
  const [loading, setLoading] = useState(false);

  // 统一样式类
  const inputClass =
    "h-8 w-full rounded-md border border-gray-300 px-2 py-1 text-xs shadow-sm focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition-all placeholder-gray-300";
  const labelClass = "mb-1 block text-xs font-medium text-gray-500";

  const fetchSources = useCallback(
    async (pt = productType) => {
      try {
        const res = await fetch(
          `/api/admin/price-rules/sources?productType=${encodeURIComponent(pt)}`,
          {
            cache: "no-store",
          }
        );
        const data = await res.json();
        if (data?.ok) setSourceOptions(Array.isArray(data.items) ? data.items : []);
        else setSourceOptions([]);
      } catch {
        setSourceOptions([]);
      }
    },
    [productType]
  );

  /* 拉取规则：按 productType + sourceKey */
  const fetchRules = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set("productType", productType);
      // ✅ 有 sourceKey 才带上；为空表示“通用”
      if (sourceKey) qs.set("sourceName", sourceKey);

      const res = await fetch(`/api/admin/price-rules?${qs.toString()}`, { cache: "no-store" });
      const data = await res.json();

      if (data.ok) {
        const sorted = [...(data.items || [])].sort(
          (a, b) => (RULE_ORDER[a.ruleType] || 999) - (RULE_ORDER[b.ruleType] || 999)
        );
        setRules(sorted);
      } else {
        setRules([]);
      }
    } catch (error) {
      console.error(error);
      setRules([]);
    } finally {
      setLoading(false);
    }
  }, [productType, sourceKey]);

  useEffect(() => {
    // 切产品：先拉来源列表，再拉规则
    fetchSources(productType);
    fetchRules();
    // 切产品时退出编辑（避免跨产品编辑错）
    setEditingRule(null);
  }, [productType, fetchRules, fetchSources]);

  useEffect(() => {
    // 切来源：刷新规则，退出编辑
    fetchRules();
    setEditingRule(null);
  }, [sourceKey, fetchRules]);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (!sourceMenuRef.current?.contains(event.target as Node)) {
        setSourceMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  function handleEdit(rule: Record<string, unknown>) {
    setEditingRule(rule);
    toast("已进入编辑模式", { icon: "✏️" });
  }

  async function handleDelete(id: number) {
    if (!confirm("确定删除该规则吗？")) return;
    const res = await fetch(`/api/admin/price-rules?id=${id}`, { method: "DELETE" });
    const data = await res.json();
    if (data.ok) {
      toast.success("删除成功");
      fetchRules();
    }
  }

  const groupedRules = useMemo(() => groupRules(rules), [rules]);

  const sourceTip = sourceKey ? `当前来源：${sourceKey}` : "当前来源：通用（不区分厂家）";

  return (
    <div className="bg-white border rounded-xl shadow-sm p-4 flex flex-col min-h-[calc(100vh-180px)]">
      {/* 顶部标题栏 */}
      <div className="flex items-center justify-between mb-4 pb-2 border-b border-gray-100">
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2">
            <span className="h-4 w-1 bg-emerald-600 rounded-full"></span>
            加价规则列表
          </h2>
          <div className="text-[10px] text-gray-500">{sourceTip}</div>
        </div>

        <button
          onClick={fetchRules}
          className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-800 hover:bg-gray-100 px-2 py-1 rounded transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          刷新
        </button>
      </div>

      {/* 产品类型选择 */}
      <div className="mb-3">
        <label className={labelClass}>适用产品</label>
        <select
          value={productType}
          onChange={(e) => setProductType(e.target.value)}
          className={inputClass}
        >
          {baseProducts.map((p) => (
            <option key={p.code} value={p.code}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {/* ✅ NEW：价格来源（厂家） */}
      <div className="mb-4">
        <label className={labelClass}>价格来源 (厂家)</label>

        <div className="relative" ref={sourceMenuRef}>
          <input
            value={sourceKey}
            onChange={(e) => setSourceKey(normalizeSourceKey(e.target.value))}
            className={`${inputClass} pr-9`}
            placeholder="留空=通用；输入/选择：天钢、丰隆..."
          />
          <button
            type="button"
            onClick={() => setSourceMenuOpen((open) => !open)}
            className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-800"
            title="选择厂家"
            aria-label="选择厂家"
          >
            <ChevronDown className="h-4 w-4" />
          </button>

          {sourceMenuOpen && (
            <div className="absolute left-0 right-0 top-9 z-30 max-h-56 overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 text-xs shadow-lg">
              {sourceOptions.length === 0 ? (
                <div className="px-3 py-2 text-gray-400">暂无厂家来源</div>
              ) : (
                sourceOptions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setSourceKey(s);
                      setSourceMenuOpen(false);
                    }}
                    className={`block w-full px-3 py-2 text-left hover:bg-emerald-50 ${
                      sourceKey === s ? "font-semibold text-emerald-700" : "text-gray-800"
                    }`}
                  >
                    {s}
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="mt-1 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSourceKey("")}
            className="text-[10px] text-gray-500 hover:text-emerald-700 underline"
          >
            切换为通用规则
          </button>
          <button
            type="button"
            onClick={() => fetchSources(productType)}
            className="text-[10px] text-gray-500 hover:text-gray-800 underline"
          >
            重新加载来源列表
          </button>
        </div>
      </div>

      {/* 新增/编辑规则表单区域 */}
      <div className="mb-4 bg-emerald-50/50 p-3 rounded-lg border border-emerald-100">
        <div className="flex justify-between items-center mb-2">
          <span className="text-xs font-semibold text-emerald-800">
            {editingRule ? "✏️ 编辑规则" : "➕ 新增规则"}
          </span>
          {editingRule && (
            <button
              onClick={() => setEditingRule(null)}
              className="text-[10px] text-gray-500 hover:text-red-500 underline"
            >
              取消编辑
            </button>
          )}
        </div>

        <RuleForm
          productType={productType}
          sourceType={"factory"} // ✅ NEW：最小改法固定 factory
          sourceName={sourceKey ? sourceKey : null} // ✅ NEW：null=通用
          onSaved={() => {
            fetchRules();
            setEditingRule(null);
            // 保存后顺手刷新来源列表（新增来源时下拉马上可见）
            fetchSources(productType);
          }}
          editingRule={editingRule}
        />
      </div>

      {/* 规则列表区域 */}
      <div className="flex flex-col border-t pt-2">
        <h3 className="text-xs font-bold text-gray-700 mb-2 px-1">当前规则概览</h3>

        <div className="max-h-[32rem] overflow-y-auto pr-1 space-y-4 pb-2">
          {Object.keys(groupedRules).length === 0 ? (
            <div className="text-center py-10 text-gray-400 text-xs">暂无规则，请在上方添加</div>
          ) : (
            Object.keys(groupedRules)
              .sort((a, b) => (RULE_ORDER[a] || 999) - (RULE_ORDER[b] || 999))
              .map((group) => {
                const Icon = ICON_MAP[group] || Layers;

                return (
                  <div key={group}>
                    <div className="flex items-center gap-2 mb-2 px-1 sticky top-0 bg-white z-10 py-1">
                      <Icon className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-xs font-bold text-gray-600">
                        {RULE_LABEL_MAP[group] || group}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {groupedRules[group].map((r) => {
                        const isCommon = !toStr(r.sourceName);
                        const conditionText = toStr(r.condition);
                        const adjustText = toStr(r.adjustValue);
                        const ruleId = Number(r.id);
                        return (
                          <div
                            key={ruleId || conditionText}
                            className="group border border-gray-200 rounded-lg p-2.5 bg-white hover:border-emerald-300 hover:shadow-sm transition-all flex justify-between items-center"
                          >
                            <div className="flex flex-col">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-gray-800">
                                  {conditionText}
                                </span>
                                <span
                                  className={`text-[10px] px-1.5 py-0.5 rounded border ${
                                    isCommon
                                      ? "bg-gray-50 text-gray-600 border-gray-200"
                                      : "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  }`}
                                >
                                  {isCommon ? "通用" : toStr(r.sourceName)}
                                </span>
                              </div>

                              <span className="text-[10px] text-gray-500 mt-0.5">
                                加价:{" "}
                                <span className="text-emerald-600 font-medium">{adjustText}</span>{" "}
                                元/吨
                              </span>
                            </div>

                            <div className="flex gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={() => handleEdit(r)}
                                className="p-1.5 rounded-md hover:bg-blue-50 text-blue-600 transition-colors"
                                title="编辑"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>

                              <button
                                onClick={() => handleDelete(ruleId)}
                                className="p-1.5 rounded-md hover:bg-red-50 text-red-600 transition-colors"
                                title="删除"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
          )}
        </div>
      </div>
    </div>
  );
}
