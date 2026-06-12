// src/app/admin/spec-preview/[id]/page.tsx
"use client";

import { use, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { formatDateInShanghai, formatTimeInShanghai } from "@/lib/date";
import {
  Filter,
  Layers,
  Ruler,
  Database,
  Package,
  AlertCircle,
  RefreshCw,
  DollarSign,
  LayoutList,
  Calculator,
  ChevronDown,
  ChevronLeft,
} from "lucide-react";

import { getProductLabel, PRODUCT_CATALOG } from "@/lib/productCatalog";

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

interface RuleHitLite {
  ruleType: string;
  condition?: string;
  adjustValue: number;
}

/**
 * ✅ SpecItem：兼容“宽度型（带钢/卷板）”与“型号型（型钢/管材等）”
 * - width：卷板/带钢宽度
 * - specification/spec/model：型钢型号（例如 80*40*20）
 */
interface SpecItem {
  // ✅ 型号字段（新增）
  specification?: string | null;
  spec?: string | null;
  model?: string | null;

  thickness: string;
  width?: string | null; // ✅ 允许为空：型钢没有 width
  material: string;

  costTaxIncluded: number; // 快照含税销售价
  costNet?: number | null;
  weight?: number | null;
  weightPerMeter?: number | null;
  weightPerPiece?: number | null;
  pack?: string | null;
  ruleHits: RuleHitLite[];

  // ✅ 审计字段
  auditTaxIncluded?: number | null;
  auditDelta?: number | null;
  auditOk?: boolean;
  auditMsg?: string | null;
}

interface BasePriceLite {
  id: number;
  snapshotType: "base" | "pipe" | "profile";
  productType: string; // ✅ 统一：code
  source: string;
  warehouseName: string | null;
  category: string;
  specCount?: number;
  hasSpecJson?: boolean;
}

interface MatrixData {
  basePriceId: number;
  snapshotType?: "base" | "pipe" | "profile";
  productType: string; // ✅ 统一：code
  source: string;
  warehouseName: string | null;
  updatedAt: string;
  specCount: number;
  spec: SpecItem[];
}

const formatMoney = (val: number) =>
  new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" }).format(val);

const formatNumber = (val?: number | null) => {
  if (typeof val !== "number" || !Number.isFinite(val) || val <= 0) return "";
  return val.toFixed(3).replace(/\.?0+$/, "");
};

function supplierUniqKey(s: BasePriceLite) {
  return [
    String(s.category || ""),
    String(s.snapshotType || ""),
    String(s.warehouseName || ""),
    String(s.source || ""),
    String(s.productType || ""),
  ].join("|");
}

function selectionValue(snapshotType: BasePriceLite["snapshotType"] | undefined, id: number) {
  return `${snapshotType || "base"}:${id}`;
}

function parseSelectionValue(value: string): {
  snapshotType: BasePriceLite["snapshotType"];
  id: string;
} {
  const [rawType, rawId] = String(value || "").split(":");
  const snapshotType =
    rawType === "pipe" || rawType === "profile" || rawType === "base" ? rawType : "base";
  return { snapshotType, id: rawId || rawType || "" };
}

// ✅ 统一展示：label（code）
function prettyProductType(code?: string | null) {
  const c = String(code || "").trim();
  if (!c) return "";
  const label = getProductLabel(c);
  return label && label !== c ? `${label}（${c}）` : c;
}

/** ✅ 判断：这个 productType 是否更像“型号型”（优先用 specification） */
function isModelBasedProductType(productType?: string | null) {
  const t = String(productType || "").trim();
  if (!t) return false;
  // 你当前先上线：C/Z 型钢；后面管类、型钢类也可以加到这里
  return ["c_steel", "z_steel"].includes(t);
}

/** ✅ 取展示用“规格”：优先 specification/spec/model，最后才回退 width */
function getDisplaySpec(item: SpecItem): string {
  const spec = item.spec || item.specification || item.model || item.width || "";
  return String(spec).trim() || "-";
}

export default function SpecPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const initialId = resolvedParams.id;

  const router = useRouter();
  const searchParams = useSearchParams();
  const initialSnapshotTypeParam = searchParams.get("snapshotType");
  const [currentBasePriceId, setCurrentBasePriceId] = useState<string>(initialId);
  const [currentSnapshotType, setCurrentSnapshotType] = useState<
    BasePriceLite["snapshotType"] | ""
  >(
    initialSnapshotTypeParam === "pipe" ||
      initialSnapshotTypeParam === "profile" ||
      initialSnapshotTypeParam === "base"
      ? initialSnapshotTypeParam
      : ""
  );
  const [data, setData] = useState<MatrixData | null>(null);
  const [loading, setLoading] = useState(true);
  const [resolving, setResolving] = useState(false);

  const [suppliersAll, setSuppliersAll] = useState<BasePriceLite[]>([]);

  // ✅ 当前选择项（用于拿到 productType 传给后端，减少误判）
  const selectedSupplier = useMemo(() => {
    const idNum = Number(currentBasePriceId);
    return (
      suppliersAll.find(
        (s) => s.id === idNum && (!currentSnapshotType || s.snapshotType === currentSnapshotType)
      ) ||
      suppliersAll.find((s) => s.id === idNum) ||
      null
    );
  }, [suppliersAll, currentBasePriceId, currentSnapshotType]);

  const backHref = useMemo(() => {
    const from = String(searchParams.get("from") || "").trim();
    if (from.startsWith("/admin/")) return from;
    return "/admin/prices?tab=logic";
  }, [searchParams]);

  const isNumericId = useMemo(
    () => /^\d+$/.test(String(currentBasePriceId || "").trim()),
    [currentBasePriceId]
  );

  // --- A0. 兼容中文入口（如：热轧带钢矩阵） ---
  useEffect(() => {
    if (isNumericId || resolving) return;

    const rawLabel = decodeURIComponent(String(currentBasePriceId || "")).trim();
    const name = rawLabel.replace(/矩阵$/g, "").trim();
    if (!name) {
      setLoading(false);
      return;
    }

    const byLabel =
      PRODUCT_CATALOG.find((p) => p.label === name) ||
      PRODUCT_CATALOG.find((p) => name.includes(p.label)) ||
      PRODUCT_CATALOG.find((p) => Array.isArray(p.alias) && p.alias.includes(name));

    const productType = byLabel?.code || "";
    if (!productType) {
      setLoading(false);
      return;
    }

    const resolveBasePriceId = async () => {
      try {
        setResolving(true);
        const url = `/api/admin/base-prices?productType=${encodeURIComponent(
          productType
        )}&latest=1&take=1`;
        const res = await fetch(url, { cache: "no-store" });
        const json = await res.json();
        const first = Array.isArray(json.items) ? json.items[0] : null;
        const basePriceId = first?.id ? Number(first.id) : NaN;
        if (!Number.isFinite(basePriceId) || basePriceId <= 0) {
          setLoading(false);
          return;
        }
        const nextId = String(basePriceId);
        setCurrentBasePriceId(nextId);
        router.replace(`/admin/spec-preview/${basePriceId}`);
      } catch (e) {
        console.error("解析矩阵入口失败", e);
        setLoading(false);
      } finally {
        setResolving(false);
      }
    };

    resolveBasePriceId();
  }, [currentBasePriceId, isNumericId, resolving, router]);

  // --- A. 初始化：加载所有可选供应商 ---
  useEffect(() => {
    const loadAllSuppliers = async () => {
      try {
        const res = await fetch(`/api/admin/spec-json?list=suppliers`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok || !Array.isArray(json.items)) return;

        const rawItems: BasePriceLite[] = json.items.map((item: unknown) => {
          const i = asRecord(item) || {};
          return {
            id: Number(i.basePriceId ?? i.id),
            snapshotType:
              i.snapshotType === "pipe" || i.snapshotType === "profile" ? i.snapshotType : "base",
            productType: String(i.productType ?? ""),
            source: String(i.source ?? ""),
            warehouseName: (i.warehouseName as string | null) ?? null,
            category: (i.category as string) || "基础价",
            specCount: typeof i.specCount === "number" ? i.specCount : undefined,
            hasSpecJson: typeof i.hasSpecJson === "boolean" ? i.hasSpecJson : undefined,
          };
        });

        const validItems = rawItems.filter((s) => Number.isFinite(s.id) && s.id > 0);

        // ✅ 按 “category + 仓库 + source + productType(code)” 去重，保留最新 id
        const uniqMap = new Map<string, BasePriceLite>();
        for (const s of validItems) {
          const key = supplierUniqKey(s);
          const existing = uniqMap.get(key);
          if (!existing || s.id > existing.id) uniqMap.set(key, s);
        }

        setSuppliersAll(Array.from(uniqMap.values()));
      } catch (err) {
        console.error("加载列表失败", err);
      }
    };
    loadAllSuppliers();
  }, []);

  // --- B. 核心逻辑：加载矩阵数据 ---
  useEffect(() => {
    let isCurrentRequest = true;

    async function loadMatrix() {
      if (!currentBasePriceId) return;
      if (!isNumericId) return;

      setLoading(true);
      setData(null);
      setFilters({ thickness: "", specOrWidth: "", material: "", auditOnlyMismatch: false });
      setPagination((p) => ({ ...p, page: 1 }));

      try {
        const hintType =
          selectedSupplier?.productType ||
          data?.productType || // 如果 suppliers 还没加载出来，至少用已有 data（通常第一次没有）
          "";

        const hintSnapshotType = selectedSupplier?.snapshotType || currentSnapshotType || "";

        const url = `/api/admin/spec-json?basePriceId=${encodeURIComponent(currentBasePriceId)}${
          hintSnapshotType ? `&snapshotType=${encodeURIComponent(hintSnapshotType)}` : ""
        }${hintType ? `&productType=${encodeURIComponent(hintType)}` : ""}`;

        const res = await fetch(url, { cache: "no-store" });
        const json = await res.json();

        if (!isCurrentRequest) return;

        if (json.ok && json.items?.[0]) {
          const nextData = json.items[0] as MatrixData;
          setData(nextData);
          if (!currentSnapshotType && nextData.snapshotType) {
            setCurrentSnapshotType(nextData.snapshotType);
          }
        } else {
          setData(null);
        }
        setLoading(false);
      } catch (e) {
        if (!isCurrentRequest) return;
        console.error("加载矩阵失败", e);
        setLoading(false);
      }
    }

    loadMatrix();
    return () => {
      isCurrentRequest = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentBasePriceId, currentSnapshotType, selectedSupplier?.productType]);

  // --- C. 数据计算 ---
  const [filters, setFilters] = useState({
    thickness: "",
    // ✅ 原 width 改为 specOrWidth：型号型筛 specification；宽度型筛 width
    specOrWidth: "",
    material: "",
    auditOnlyMismatch: false,
  });
  const [pagination, setPagination] = useState({ page: 1, pageSize: 100 });

  const fullSpecList = useMemo(() => data?.spec || [], [data]);

  const isModelBased = useMemo(
    () => data?.snapshotType !== "base" || isModelBasedProductType(data?.productType),
    [data?.productType, data?.snapshotType]
  );
  const isSnapshotMode = data?.snapshotType === "pipe" || data?.snapshotType === "profile";

  const options = useMemo(() => {
    const t = new Set<string>();
    const sw = new Set<string>(); // ✅ specOrWidth
    const m = new Set<string>();

    fullSpecList.forEach((item) => {
      if (item.thickness) t.add(item.thickness);
      const specVal = getDisplaySpec(item);
      if (specVal && specVal !== "-") sw.add(specVal);
      if (item.material) m.add(item.material);
    });

    return {
      thickness: Array.from(t).sort((a, b) => parseFloat(a) - parseFloat(b)),
      specOrWidth: Array.from(sw),
      material: Array.from(m),
    };
  }, [fullSpecList]);

  const filteredList = useMemo(() => {
    return fullSpecList.filter((item) => {
      if (filters.thickness && item.thickness !== filters.thickness) return false;

      // ✅ 型号型：筛 specification/spec/model
      // ✅ 宽度型：筛 width（但也用 getDisplaySpec 保底）
      if (filters.specOrWidth) {
        const v = getDisplaySpec(item);
        if (v !== filters.specOrWidth) return false;
      }

      if (filters.material && item.material !== filters.material) return false;

      if (filters.auditOnlyMismatch) {
        if (item.auditTaxIncluded == null) return false;
        if (item.auditOk === true) return false;
      }
      return true;
    });
  }, [fullSpecList, filters]);

  const pagedList = useMemo(() => {
    const start = (pagination.page - 1) * pagination.pageSize;
    return filteredList.slice(start, start + pagination.pageSize);
  }, [filteredList, pagination]);

  const chartData = useMemo(() => {
    const tMap = new Map<string, { total: number; count: number }>();
    fullSpecList.forEach((s) => {
      const name = isSnapshotMode ? getDisplaySpec(s) : s.thickness;
      if (!name || name === "-") return;
      const prev = tMap.get(name) || { total: 0, count: 0 };
      tMap.set(name, {
        total: prev.total + (s.costTaxIncluded || 0),
        count: prev.count + 1,
      });
    });
    return Array.from(tMap.entries())
      .map(([name, v]) => ({ name, avgCost: Math.round(v.total / v.count) }))
      .sort((a, b) => a.name.localeCompare(b.name, "zh-CN", { numeric: true }))
      .slice(0, 30);
  }, [fullSpecList, isSnapshotMode]);

  const dropdownOptions = useMemo(() => {
    const list = [...suppliersAll];
    const currentIdNum = Number(currentBasePriceId);

    if (Number.isFinite(currentIdNum) && !list.some((s) => s.id === currentIdNum)) {
      list.push({
        id: currentIdNum,
        productType: data?.productType || "",
        source: data?.source || "加载中",
        warehouseName: data?.warehouseName || null,
        category: "当前查看",
        snapshotType: data?.snapshotType || currentSnapshotType || "base",
      });
    }

    const uniqueById = new Map<string, BasePriceLite>();
    for (const item of list) {
      const key = selectionValue(item.snapshotType, item.id);
      const existing = uniqueById.get(key);
      if (!existing || item.category === "当前查看") {
        uniqueById.set(key, item);
      }
    }

    return Array.from(uniqueById.values()).sort((a, b) => {
      if (a.category !== b.category) return a.category.localeCompare(b.category, "zh-CN");
      const wa = a.warehouseName || "";
      const wb = b.warehouseName || "";
      if (wa !== wb) return wa.localeCompare(wb, "zh-CN");
      const sa = a.source || "";
      const sb = b.source || "";
      if (sa !== sb) return sa.localeCompare(sb, "zh-CN");
      return (a.productType || "").localeCompare(b.productType || "");
    });
  }, [suppliersAll, currentBasePriceId, currentSnapshotType, data]);

  // 统计：审计通过/失败数量
  const auditStats = useMemo(() => {
    let ok = 0;
    let mismatch = 0;
    let na = 0;

    for (const s of fullSpecList) {
      if (s.auditTaxIncluded == null) na++;
      else if (s.auditOk) ok++;
      else mismatch++;
    }
    return { ok, mismatch, na };
  }, [fullSpecList]);

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6 bg-gray-50/50 min-h-screen">
      {/* 顶部栏 */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-4 rounded-xl shadow-sm border border-gray-100">
        <div>
          <button
            type="button"
            onClick={() => router.push(backHref)}
            className="mb-3 inline-flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-4 py-2 text-sm font-semibold text-gray-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
          >
            <ChevronLeft className="h-4 w-4" />
            返回上一页
          </button>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <Database className="text-blue-600" />{" "}
            {isSnapshotMode ? "价格快照透视" : "规格矩阵透视"}
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            {isSnapshotMode ? (
              <>
                快照说明：展示管类/型钢最新 snapshotJson
                行数据，用于核对前台查价字段，不做规则重算审计。
              </>
            ) : (
              <>
                审计说明：使用<strong>同一套报价引擎</strong>重新计算“含税销售价”，对比快照
                costTaxIncluded。
              </>
            )}
          </p>
          {isSnapshotMode ? (
            <p className="text-[12px] text-gray-500 mt-2">
              快照统计：共 {fullSpecList.length} 行，筛选后 {filteredList.length} 行。
            </p>
          ) : (
            <p className="text-[12px] text-gray-500 mt-2">
              审计统计：通过 {auditStats.ok}，不一致 {auditStats.mismatch}，不支持/缺参{" "}
              {auditStats.na}
            </p>
          )}
          {data?.productType ? (
            <p className="text-[12px] text-gray-500 mt-1">
              当前品类：
              <span className="font-semibold text-gray-700">
                {prettyProductType(data.productType)}
              </span>
            </p>
          ) : null}
        </div>

        {/* 下拉框 */}
        <div className="relative flex w-full items-center gap-3 bg-gray-50 p-2 rounded-lg border border-gray-200 hover:border-blue-300 transition-colors sm:w-auto">
          <Package className="w-4 h-4 text-gray-500" />
          <select
            className="appearance-none bg-transparent text-sm font-semibold text-blue-700 outline-none pr-8 cursor-pointer w-full min-w-0 max-w-full overflow-hidden text-ellipsis whitespace-nowrap sm:min-w-[320px]"
            value={selectionValue(
              currentSnapshotType || selectedSupplier?.snapshotType,
              Number(currentBasePriceId)
            )}
            onChange={(e) => {
              const next = parseSelectionValue(e.target.value);
              setCurrentSnapshotType(next.snapshotType);
              setCurrentBasePriceId(next.id);
            }}
          >
            {dropdownOptions.map((s) => (
              <option
                key={selectionValue(s.snapshotType, s.id)}
                value={selectionValue(s.snapshotType, s.id)}
              >
                [{s.category}] {s.warehouseName ? `${s.warehouseName} / ` : ""}
                {s.source} - {prettyProductType(s.productType)}
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3 pointer-events-none" />
        </div>
      </div>

      {!data && loading ? (
        <div className="p-20 text-center flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 text-blue-500 animate-spin" />
          <p className="text-gray-400 text-sm">正在加载数据，请稍候...</p>
        </div>
      ) : !data ? (
        <div className="flex flex-col items-center justify-center h-64 bg-white rounded-xl border border-dashed border-gray-300">
          <AlertCircle className="w-10 h-10 text-gray-300 mb-2" />
          <p className="text-gray-500 font-medium">未找到对应报价快照的数据</p>
          <p className="text-xs text-gray-400 mt-2">
            提示：确认该 ID 对应的基础价/快照存在，并且已生成 specJson / snapshotJson。
          </p>
        </div>
      ) : (
        <>
          {/* 顶部统计卡片 */}
          <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              icon={<Layers className="text-purple-500" />}
              label="生成时间"
              value={formatDateInShanghai(data.updatedAt)}
              subValue={formatTimeInShanghai(data.updatedAt)}
            />
            <StatCard
              icon={<LayoutList className="text-blue-500" />}
              label="SKU 总数"
              value={data.specCount}
              subValue="个规格组合"
            />
            <StatCard
              icon={<Ruler className="text-orange-500" />}
              label="矩阵维度"
              value={`${options.thickness.length} × ${options.specOrWidth.length}`}
              subValue={
                isSnapshotMode ? "厚度 × 规格" : isModelBased ? "厚度 × 型号" : "厚度 × 宽度"
              }
            />
            <StatCard
              icon={<Calculator className="text-pink-500" />}
              label="报价算法"
              value={isSnapshotMode ? "快照透视" : "个位3/7入"}
              subValue={isSnapshotMode ? "不做规则审计" : "钢贸取整"}
            />
          </div>

          {/* 图表 + 筛选 */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 bg-white p-5 rounded-xl border shadow-sm">
              <h3 className="text-sm font-bold text-gray-800 mb-4 flex items-center gap-2">
                <DollarSign className="w-4 h-4" /> 成本分布趋势（快照含税）
              </h3>
              <div className="h-[250px] w-full">
                <ResponsiveContainer>
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="name" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip cursor={{ fill: "#f8fafc" }} />
                    <Bar
                      dataKey="avgCost"
                      name="平均成本"
                      fill="#3b82f6"
                      radius={[4, 4, 0, 0]}
                      barSize={24}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border shadow-sm">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                  <Filter className="w-4 h-4" /> 动态筛选器
                </h3>
                <button
                  onClick={() =>
                    setFilters({
                      thickness: "",
                      specOrWidth: "",
                      material: "",
                      auditOnlyMismatch: false,
                    })
                  }
                  className="text-[11px] text-blue-600 bg-blue-50 px-2 py-1 rounded"
                >
                  重置
                </button>
              </div>

              <div className="space-y-5">
                <FilterSelect
                  label="厚度"
                  value={filters.thickness}
                  onChange={(v) => setFilters((p) => ({ ...p, thickness: v }))}
                  options={options.thickness}
                />
                <FilterSelect
                  label={isModelBased ? "型号" : "宽度"}
                  value={filters.specOrWidth}
                  onChange={(v) => setFilters((p) => ({ ...p, specOrWidth: v }))}
                  options={options.specOrWidth}
                />
                <FilterSelect
                  label="材质"
                  value={filters.material}
                  onChange={(v) => setFilters((p) => ({ ...p, material: v }))}
                  options={options.material}
                />

                {!isSnapshotMode && (
                  <label className="flex items-center gap-2 text-xs text-gray-700">
                    <input
                      type="checkbox"
                      checked={filters.auditOnlyMismatch}
                      onChange={(e) =>
                        setFilters((p) => ({ ...p, auditOnlyMismatch: e.target.checked }))
                      }
                    />
                    只看审计不一致
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* 表格 */}
          <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <h3 className="font-bold text-gray-800 text-sm">
                {isSnapshotMode ? "SKU 明细（快照字段）" : "SKU 明细（快照 vs 审计）"}
              </h3>
              <select
                className="text-xs border rounded px-2 py-1 outline-none"
                value={pagination.pageSize}
                onChange={(e) =>
                  setPagination((p) => ({ ...p, pageSize: Number(e.target.value), page: 1 }))
                }
              >
                <option value={50}>50条/页</option>
                <option value={100}>100条/页</option>
                <option value={500}>500条/页</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-50 text-gray-500 font-semibold text-[11px] uppercase">
                  <tr>
                    <th className="px-6 py-4 border-b">
                      {isModelBased ? "型号/规格" : "规格/宽度"}
                    </th>
                    <th className="px-6 py-4 border-b">厚度</th>
                    <th className="px-6 py-4 border-b">材质</th>
                    {isSnapshotMode && <th className="px-6 py-4 border-b">理论重量</th>}
                    {isSnapshotMode && <th className="px-6 py-4 border-b">支/件</th>}
                    <th className="px-6 py-4 border-b text-right">
                      {isSnapshotMode ? "含税价" : "快照含税销售价"}
                    </th>
                    {isSnapshotMode ? (
                      <th className="px-6 py-4 border-b text-right">不含税价</th>
                    ) : (
                      <>
                        <th className="px-6 py-4 border-b text-right bg-blue-50/50 text-blue-700">
                          审计含税销售价
                        </th>
                        <th className="px-6 py-4 border-b text-right">差值Δ</th>
                        <th className="px-6 py-4 border-b">生效规则</th>
                      </>
                    )}
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {pagedList.map((item, idx) => {
                    const auditVal = item.auditTaxIncluded;
                    const ok = item.auditOk === true;
                    const mismatch = auditVal != null && !ok;

                    return (
                      <tr key={idx} className="hover:bg-blue-50/20 transition-colors">
                        <td className="px-6 py-3 font-medium text-gray-900">
                          {getDisplaySpec(item)}
                        </td>
                        <td className="px-6 py-3 text-gray-600">{item.thickness || ""}</td>
                        <td className="px-6 py-3 text-gray-500">{item.material || ""}</td>
                        {isSnapshotMode && (
                          <td className="px-6 py-3 text-gray-600">
                            {item.weightPerPiece
                              ? `${formatNumber(item.weightPerPiece)} kg/支`
                              : item.weightPerMeter
                                ? `${formatNumber(item.weightPerMeter)} kg/m`
                                : item.weight
                                  ? formatNumber(item.weight)
                                  : "—"}
                          </td>
                        )}
                        {isSnapshotMode && (
                          <td className="px-6 py-3 text-sky-700 font-semibold">
                            {item.pack || "—"}
                          </td>
                        )}

                        <td className="px-6 py-3 text-right text-gray-600 font-mono">
                          {formatMoney(item.costTaxIncluded)}
                        </td>

                        {isSnapshotMode ? (
                          <td className="px-6 py-3 text-right text-gray-600 font-mono">
                            {item.costNet ? formatMoney(item.costNet) : "—"}
                          </td>
                        ) : (
                          <>
                            <td className="px-6 py-3 text-right font-bold font-mono bg-blue-50/30">
                              {auditVal == null ? (
                                <span className="text-red-600 text-xs">
                                  审计失败
                                  <span className="block text-[11px] text-red-500">
                                    {item.auditMsg || "参数不足"}
                                  </span>
                                </span>
                              ) : ok ? (
                                <span className="text-green-700">{formatMoney(auditVal)}</span>
                              ) : (
                                <span className="text-orange-700">
                                  {formatMoney(auditVal)}
                                  <span className="block text-[11px] text-orange-600">
                                    {item.auditMsg || "不一致"}
                                  </span>
                                </span>
                              )}
                            </td>

                            <td className="px-6 py-3 text-right font-mono">
                              {auditVal == null ? (
                                <span className="text-gray-400">—</span>
                              ) : (
                                <span
                                  className={
                                    mismatch ? "text-orange-700 font-bold" : "text-gray-500"
                                  }
                                >
                                  {item.auditDelta ?? auditVal - item.costTaxIncluded}
                                </span>
                              )}
                            </td>

                            <td className="px-6 py-3">
                              <div className="flex flex-wrap gap-1">
                                {item.ruleHits?.map((r, i) => (
                                  <span
                                    key={i}
                                    className="px-1.5 py-0.5 bg-orange-50 text-orange-600 text-[10px] rounded border border-orange-100"
                                  >
                                    {r.ruleType}: +{r.adjustValue}
                                  </span>
                                ))}
                              </div>
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="p-4 border-t flex justify-center items-center gap-4 bg-gray-50/30">
              <button
                disabled={pagination.page === 1}
                onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
                className="px-4 py-1.5 border rounded-lg text-xs hover:bg-white disabled:opacity-30 shadow-sm"
              >
                上一页
              </button>
              <span className="text-xs text-gray-500">
                第 {pagination.page} /{" "}
                {Math.max(1, Math.ceil(filteredList.length / pagination.pageSize))} 页
              </span>
              <button
                disabled={pagination.page * pagination.pageSize >= filteredList.length}
                onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
                className="px-4 py-1.5 border rounded-lg text-xs hover:bg-white disabled:opacity-30 shadow-sm"
              >
                下一页
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  subValue,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  subValue: string;
}) {
  return (
    <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-100 shadow-sm flex items-start justify-between">
      <div>
        <p className="text-[11px] sm:text-xs font-medium text-gray-400 mb-1">{label}</p>
        <p className="text-lg sm:text-2xl font-bold text-gray-800 tracking-tight">{value}</p>
        <p className="text-[11px] sm:text-xs text-gray-500 mt-1">{subValue}</p>
      </div>
      <div className="p-2 sm:p-2.5 bg-gray-50 rounded-xl">{icon}</div>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <div className="space-y-2">
      <label className="text-[11px] font-bold text-gray-400 uppercase ml-1">{label}</label>
      <select
        className="w-full text-xs border border-gray-200 rounded-lg px-3 py-2.5 bg-gray-50 outline-none transition-all cursor-pointer"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">全部显示</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}
