// src/components/admin/price-rules/RuleForm.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { Save, AlertCircle } from "lucide-react";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";
import toast from "react-hot-toast";

/** 规则类型对应中文 */
const RULE_LABELS: Record<string, string> = {
  thickness: "厚度",
  width: "宽度",
  material: "材质",
  zinc: "锌层",
  color: "颜色",
  height: "高度 H",
  wing: "翼宽 B",
  model: "型号",
  custom: "自定义表达式",
};

type ProductCatalogItemLoose = (typeof PRODUCT_CATALOG)[number] & {
  heightList?: string[];
  wingList?: string[];
  modelList?: string[];
  specList?: Array<{
    size: string;
    thickness: number;
    stripWidth?: number | null;
    weight?: number | null;
  }>;
};

function uniqStr(arr: string[]) {
  const set = new Set<string>();
  for (const s of arr) {
    const v = String(s || "").trim();
    if (v) set.add(v);
  }
  return Array.from(set.values());
}

function toStr(val: unknown) {
  return (val ?? "").toString();
}

export default function RuleForm({
  productType,
  sourceType,
  sourceName,
  onSaved,
  editingRule,
}: {
  productType: string;
  sourceType: string; // ✅ NEW: 最小改法固定 "factory"
  sourceName: string | null; // ✅ NEW: null=通用；"天钢"=专属
  onSaved: () => void;
  editingRule?: unknown | null;
}) {
  const product = useMemo(() => {
    return (
      (PRODUCT_CATALOG.find((p) => p.code === productType) as
        | ProductCatalogItemLoose
        | undefined) ?? undefined
    );
  }, [productType]);

  const [ruleType, setRuleType] = useState("material");
  const [condition, setCondition] = useState("");
  const [adjustValue, setAdjustValue] = useState("");
  const [loading, setLoading] = useState(false);
  const editingRecord = useMemo(
    () =>
      editingRule && typeof editingRule === "object"
        ? (editingRule as Record<string, unknown>)
        : null,
    [editingRule]
  );

  /** 型号下拉候选 */
  const modelOptions = useMemo(() => {
    if (!product) return [];
    const fromModelList = uniqStr((product as ProductCatalogItemLoose).modelList || []);
    if (fromModelList.length > 0) return fromModelList;

    const fromSpecList = uniqStr(
      ((product as ProductCatalogItemLoose).specList || []).map((x) => x.size)
    );
    return fromSpecList;
  }, [product]);

  /** 监听编辑对象变化 */
  useEffect(() => {
    if (editingRecord) {
      setRuleType(toStr(editingRecord.ruleType));
      setCondition(toStr(editingRecord.condition));
      setAdjustValue(toStr(editingRecord.adjustValue));
    } else {
      setCondition("");
      setAdjustValue("");

      if (product) {
        if (product.thicknessList?.length) setRuleType("thickness");
        else if (product.widthList?.length) setRuleType("width");
        else if (modelOptions.length) setRuleType("model");
        else if (product.materialList?.length) setRuleType("material");
        else setRuleType("custom");
      } else {
        setRuleType("custom");
      }
    }
  }, [editingRecord, editingRule, product, modelOptions.length]);

  /** 切换产品时重置 */
  useEffect(() => {
    if (!product || editingRule) return;
    if (product.thicknessList?.length) setRuleType("thickness");
    else if (product.widthList?.length) setRuleType("width");
    else if (modelOptions.length) setRuleType("model");
    else if (product.materialList?.length) setRuleType("material");
    else setRuleType("custom");

    setCondition("");
    setAdjustValue("");
  }, [product, editingRule, modelOptions.length]);

  /** 切换规则类型时，清空条件 */
  useEffect(() => {
    if (editingRule) return;
    setCondition("");
  }, [ruleType, editingRule]);

  /** 查重 API（✅ 带 sourceName） */
  async function checkDuplicate() {
    try {
      const res = await fetch(`/api/admin/price-rules/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productType, ruleType, condition, sourceName }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      return data.exists;
    } catch {
      return false;
    }
  }

  /** 保存逻辑 */
  async function handleSave() {
    if (!condition) return toast.error("请选择条件值");
    if (!adjustValue) return toast.error("请输入加价值");

    setLoading(true);

    try {
      if (!editingRule) {
        const duplicated = await checkDuplicate();
        if (duplicated) {
          setLoading(false);
          return toast.error("❌ 该规则已存在，请勿重复添加");
        }

        const res = await fetch(`/api/admin/price-rules`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productType,
            ruleType,
            condition,
            adjustValue: Number(adjustValue),
            sourceType, // ✅ NEW
            sourceName, // ✅ NEW（null=通用）
          }),
        });

        const data = await res.json();
        if (!data.ok) throw new Error(data.msg || "保存失败");

        toast.success("✅ 新增规则成功");
      } else {
        const res = await fetch(`/api/admin/price-rules`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: editingRecord?.id,
            adjustValue: Number(adjustValue),
          }),
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || "更新失败");

        toast.success("✅ 价格修改成功");
      }

      onSaved();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  const hasThickness = !!product?.thicknessList?.length;
  const hasWidth = !!product?.widthList?.length;
  const hasHeight = !!(product as ProductCatalogItemLoose | undefined)?.heightList?.length;
  const hasWing = !!(product as ProductCatalogItemLoose | undefined)?.wingList?.length;

  const hasZinc =
    !!product?.code && (product.code.includes("galvanized") || product.code.includes("_gi"));
  const hasColor = product?.code === "coil_color";
  const hasModel = modelOptions.length > 0;

  const availableRuleTypes = [
    ...(hasThickness ? ["thickness"] : []),
    ...(hasWidth ? ["width"] : []),
    ...(product?.materialList?.length ? ["material"] : []),
    ...(hasModel ? ["model"] : []),
    ...(hasZinc ? ["zinc"] : []),
    ...(hasColor ? ["color"] : []),
    ...(hasHeight ? ["height"] : []),
    ...(hasWing ? ["wing"] : []),
    "custom",
  ];

  function renderConditionInput() {
    const disabled = !!editingRule;
    const baseClass = `border rounded px-2 py-1 text-xs w-full transition-colors ${
      disabled ? "bg-gray-100 text-gray-500 cursor-not-allowed" : "bg-white"
    }`;

    if (!product) {
      return (
        <input
          className={baseClass}
          placeholder="表达式，例如 thickness>=2.0"
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
          disabled={disabled}
        />
      );
    }

    if (ruleType === "thickness" && hasThickness)
      return (
        <select
          className={baseClass}
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
          disabled={disabled}
        >
          <option value="">选择厚度</option>
          {product.thicknessList!.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      );

    if (ruleType === "width" && hasWidth)
      return (
        <select
          className={baseClass}
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
          disabled={disabled}
        >
          <option value="">选择宽度</option>
          {product.widthList!.map((w) => (
            <option key={w} value={w}>
              {w}
            </option>
          ))}
        </select>
      );

    if (ruleType === "material" && product.materialList?.length)
      return (
        <select
          className={baseClass}
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
          disabled={disabled}
        >
          <option value="">选择材质</option>
          {product.materialList!.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      );

    if (ruleType === "model" && hasModel)
      return (
        <select
          className={baseClass}
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
          disabled={disabled}
        >
          <option value="">选择型号</option>
          {modelOptions.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      );

    if (ruleType === "height" || ruleType === "wing") {
      return (
        <input
          className={baseClass}
          placeholder={
            ruleType === "height" ? "高度条件，例如 160 或 160-200" : "翼宽条件，例如 60 或 60-80"
          }
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
          disabled={disabled}
        />
      );
    }

    return (
      <input
        className={baseClass}
        placeholder="表达式，例如 thickness>=2.0"
        value={condition}
        onChange={(e) => setCondition(e.target.value)}
        disabled={disabled}
      />
    );
  }

  return (
    <div
      className={`p-4 border rounded-xl transition-all ${
        editingRule ? "bg-orange-50 border-orange-200" : "bg-white border-gray-200"
      }`}
    >
      {editingRule && (
        <div className="flex items-center gap-2 mb-3 text-xs text-orange-700 bg-orange-100 p-2 rounded">
          <AlertCircle className="w-3.5 h-3.5" />
          <span>正在修改价格 (ID: {String(editingRecord?.id || "")})，条件不可变</span>
        </div>
      )}

      <select
        value={ruleType}
        onChange={(e) => setRuleType(e.target.value)}
        className={`border rounded px-2 py-1 text-xs mb-3 w-full ${
          editingRule ? "bg-gray-100 text-gray-400" : ""
        }`}
        disabled={!!editingRule}
      >
        {availableRuleTypes.map((t) => (
          <option key={t} value={t}>
            {RULE_LABELS[t] || t}
          </option>
        ))}
      </select>

      <div className="mb-3">{renderConditionInput()}</div>

      <div className="relative">
        <input
          type="number"
          placeholder="加价值（元/吨）"
          className={`border rounded px-2 py-1 text-xs mb-3 w-full font-bold ${
            editingRule ? "border-orange-400 text-orange-700 ring-1 ring-orange-200" : ""
          }`}
          value={adjustValue}
          onChange={(e) => setAdjustValue(e.target.value)}
        />
        {editingRule && (
          <span className="absolute right-2 top-1.5 text-[10px] text-orange-400">修改中...</span>
        )}
      </div>

      <button
        onClick={handleSave}
        disabled={loading}
        className={`w-full py-2 rounded text-xs text-white flex items-center justify-center gap-1 transition-all ${
          loading
            ? "bg-gray-400 cursor-not-allowed"
            : editingRule
              ? "bg-orange-500 hover:bg-orange-600 shadow-md"
              : "bg-emerald-600 hover:bg-emerald-700 shadow-sm"
        }`}
      >
        <Save className="w-3.5 h-3.5" />
        {loading ? "提交中..." : editingRule ? "确认修改价格" : "保存新规则"}
      </button>
    </div>
  );
}
