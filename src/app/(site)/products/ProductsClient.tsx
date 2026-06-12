"use client";

import { useMemo, useState, useCallback, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import ProductCard from "@/components/ProductCard";
import { TrendingUp, FilterX, MousePointer2 } from "lucide-react";
import {
  getProductBrowseCategories,
  getProductBrowseCategory,
  PRODUCT_CATALOG,
  type ProductBrowseCategory,
} from "@/lib/productCatalog";

type ProductItem = {
  id: number | string;
  name: string;
  spec?: string | null;
  category?: string | null;
  productType?: string | null;
  slug?: string | null;
  main_image?: string | null;
  main_image_thumb?: string | null;
  price?: number | null;
  warehouseName?: string | null;
  distance?: number | null;
  commonSpecs?: string[];
  quoteSpecCount?: number;
  materialSummary?: string | null;
  warehouseSummary?: string | null;
  warehouseCount?: number;
};

const TYPE_KEYWORDS: Record<string, string[]> = {
  strip_hot: ["strip_hot", "热轧带钢", "热带"],
  strip_galvanized: ["strip_galvanized", "镀锌带钢"],
  coil_galvanized: ["coil_galvanized", "镀锌卷板", "镀锌卷钢"],
  coil_color: ["coil_color", "彩涂卷", "彩涂卷钢"],
  c_steel: ["c_steel", "z_steel", "c型钢", "z型钢", "c/z", "c/z 型钢"],
};

const PRODUCT_TYPE_ORDER = [
  "strip_hot",
  "strip_galvanized",
  "coil_galvanized",
  "coil_color",
  "c_steel",
  "z_steel",
  "square_rect_pipe",
  "galvanized_square_rect_pipe",
  "strip_galvanized_square_rect_pipe",
  "zam_square_rect_pipe",
  "pipe_black",
  "pipe_gi",
  "strip_galvanized_round_pipe",
  "zam_round_pipe",
  "spiral_weld_pipe",
  "u_steel",
  "u_steel_gi",
  "angle_steel",
  "angle_steel_gi",
  "h_steel",
  "i_beam",
  "i_beam_gi",
  "flat_bar",
  "flat_hot_steel",
  "flat_gi_steel",
  "round_steel",
  "round_gi_steel",
] as const;

const PRODUCT_TYPE_ORDER_MAP = new Map<string, number>(
  PRODUCT_TYPE_ORDER.map((code, index) => [code, index] as const)
);

const PRODUCT_LABEL_ORDER_MAP = new Map<string, number>(
  PRODUCT_CATALOG.map((item, index) => [String(item.label || "").trim(), index] as const)
);

function matchProductTypeFilter(product: ProductItem, typeFilter: string): boolean {
  const filter = String(typeFilter || "")
    .trim()
    .toLowerCase();
  if (!filter) return true;

  const targets = [product.productType, product.category, product.name]
    .map((v) => String(v || "").toLowerCase())
    .filter(Boolean);
  if (targets.length === 0) return false;

  const keywords = TYPE_KEYWORDS[filter] || [filter];
  return keywords.some((keyword) => targets.some((t) => t.includes(keyword)));
}

type SecondaryFilterOption = {
  key: string;
  label: string;
};

function isAppleTouchDevice() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;

  const userAgent = navigator.userAgent || "";
  const platform = navigator.platform || "";
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  return (
    /iPad|iPhone|iPod/i.test(userAgent) ||
    (platform === "MacIntel" && maxTouchPoints > 1)
  );
}

function getInitialTypeFilter(typeFilter: string, category: ProductBrowseCategory) {
  if (category !== "全部") return typeFilter;
  return "";
}

function toTimestamp(value: unknown) {
  const time = new Date(String(value || "")).getTime();
  return Number.isFinite(time) ? time : 0;
}

function compareProducts(left: ProductItem, right: ProductItem) {
  const leftType = String(left.productType || "").trim();
  const rightType = String(right.productType || "").trim();

  const leftTypeRank = PRODUCT_TYPE_ORDER_MAP.get(leftType) ?? Number.MAX_SAFE_INTEGER;
  const rightTypeRank = PRODUCT_TYPE_ORDER_MAP.get(rightType) ?? Number.MAX_SAFE_INTEGER;
  if (leftTypeRank !== rightTypeRank) return leftTypeRank - rightTypeRank;

  const leftLabelRank =
    PRODUCT_LABEL_ORDER_MAP.get(String(left.name || "").trim()) ?? Number.MAX_SAFE_INTEGER;
  const rightLabelRank =
    PRODUCT_LABEL_ORDER_MAP.get(String(right.name || "").trim()) ?? Number.MAX_SAFE_INTEGER;
  if (leftLabelRank !== rightLabelRank) return leftLabelRank - rightLabelRank;

  const updatedDiff =
    toTimestamp((right as ProductItem & { updatedAt?: string | null }).updatedAt) -
    toTimestamp((left as ProductItem & { updatedAt?: string | null }).updatedAt);
  if (updatedDiff !== 0) return updatedDiff;

  const leftId = Number(left.id);
  const rightId = Number(right.id);
  if (Number.isFinite(leftId) && Number.isFinite(rightId) && leftId !== rightId) {
    return rightId - leftId;
  }

  return String(left.name || "").localeCompare(String(right.name || ""), "zh-CN");
}

export default function ProductsClient({ initialProducts }: { initialProducts: ProductItem[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const typeFilter = String(searchParams.get("type") || "")
    .trim()
    .toLowerCase();
  const categoryFilterRaw = String(searchParams.get("category") || "").trim();
  const browseCategories = useMemo(
    () => getProductBrowseCategories().map((entry) => entry.group),
    []
  );
  const initialCategory = (
    browseCategories.includes(categoryFilterRaw as ProductBrowseCategory)
      ? categoryFilterRaw
      : "全部"
  ) as ProductBrowseCategory;

  const [selectedCategory, setSelectedCategory] = useState<ProductBrowseCategory>(initialCategory);
  const [selectedType, setSelectedType] = useState<string>(
    getInitialTypeFilter(typeFilter, initialCategory)
  );
  const [enableListMotion, setEnableListMotion] = useState(false);

  useEffect(() => {
    setEnableListMotion(!isAppleTouchDevice());
  }, []);

  useEffect(() => {
    setSelectedCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    setSelectedType(getInitialTypeFilter(typeFilter, initialCategory));
  }, [initialCategory, typeFilter]);

  const secondaryOptions = useMemo(() => {
    if (selectedCategory === "全部") return [];

    const seen = new Set<string>();
    const options: SecondaryFilterOption[] = [];

    for (const product of initialProducts) {
      if (!product) continue;

      const group = getProductBrowseCategory({
        code: String(product.productType || ""),
        category: String(product.category || ""),
      });
      if (group !== selectedCategory) continue;

      const code = String(product.productType || "").trim();
      const name = String(product.name || "").trim();
      const key = (code || name).toLowerCase();
      const label = name || code;

      if (!key || !label || seen.has(key)) continue;
      seen.add(key);
      options.push({ key, label });
    }

    return options;
  }, [initialProducts, selectedCategory]);

  const handleCategoryChange = useCallback(
    (cat: ProductBrowseCategory) => {
      setSelectedCategory(cat);
      setSelectedType("");
      const next = new URLSearchParams(searchParams.toString());
      if (cat === "全部") next.delete("category");
      else next.set("category", cat);
      next.delete("type");
      const query = next.toString();
      router.replace(query ? `/products?${query}` : "/products");
    },
    [router, searchParams]
  );

  const handleTypeChange = useCallback(
    (nextType: string) => {
      setSelectedType(nextType);
      const next = new URLSearchParams(searchParams.toString());
      if (selectedCategory === "全部") next.delete("category");
      else next.set("category", selectedCategory);
      if (nextType) next.set("type", nextType);
      else next.delete("type");
      const query = next.toString();
      router.replace(query ? `/products?${query}` : "/products");
    },
    [router, searchParams, selectedCategory]
  );

  /**
   * 🔍 核心逻辑：分类 + 二级品名过滤
   */
  const filteredProducts = useMemo(() => {
    return initialProducts
      .filter((p) => {
        // 防止 null.id 错误：先过滤掉无效数据
        if (!p || p == null) {
          return false;
        }

        // 1. 分类匹配
        const group = getProductBrowseCategory({
          code: String(p.productType || ""),
          category: String(p.category || ""),
        });
        const matchCategory = selectedCategory === "全部" || group === selectedCategory;
        const matchType = matchProductTypeFilter(p, selectedType);
        return matchCategory && matchType;
      })
      .sort(compareProducts);
  }, [initialProducts, selectedCategory, selectedType]);

  // 重置操作
  const handleReset = useCallback(() => {
    setSelectedCategory("全部");
    setSelectedType("");
    if (typeFilter || categoryFilterRaw) router.replace("/products");
  }, [router, typeFilter, categoryFilterRaw]);

  return (
    <div className="container mx-auto px-4 pt-4 pb-12 md:pt-5">
      {/* 顶部标题：增加视觉层次与动态效果 */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between md:mb-6">
        <div className="text-center sm:text-left">
          <motion.h1
            initial={enableListMotion ? { opacity: 0, x: -10 } : false}
            animate={enableListMotion ? { opacity: 1, x: 0 } : undefined}
            className="text-2xl font-black tracking-tight text-gray-900 md:text-3xl"
          >
            产品中心
          </motion.h1>
          <Link
            href="/prices"
            className="group mx-auto mt-3 flex w-fit items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-md shadow-blue-100 transition-all hover:bg-blue-700 sm:hidden"
          >
            <TrendingUp size={16} className="group-hover:scale-110 transition-transform" />
            进入智能查价
          </Link>
          <p className="mt-1.5 flex items-center justify-center gap-1.5 text-sm text-gray-500 sm:justify-start">
            <MousePointer2 size={13} className="text-gray-400" />
            实时现货库存 · 规格镜像识别已开启 · 价格每日更新
          </p>
        </div>
        <Link
          href="/prices"
          className="group mx-auto hidden items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-md shadow-blue-100 transition-all hover:bg-blue-700 sm:mx-0 sm:flex"
        >
          <TrendingUp size={16} className="group-hover:scale-110 transition-transform" />
          进入智能查价
        </Link>
      </div>

      {/* 工具栏：整合搜索与过滤 */}
      <div className="mb-7 rounded-2xl border border-gray-100 bg-white p-2 shadow-sm ring-4 ring-gray-50/50 md:mb-8">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="flex flex-wrap gap-1 rounded-xl bg-gray-50 p-1 lg:min-w-fit">
            {browseCategories.map((cat) => (
              <button
                key={cat}
                onClick={() => handleCategoryChange(cat)}
                className={`rounded-lg px-4 py-1.5 text-sm font-bold transition-all ${
                  selectedCategory === cat
                    ? "scale-[1.02] bg-white text-gray-900 shadow-sm"
                    : "text-gray-500 hover:text-gray-800"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {selectedCategory !== "全部" && secondaryOptions.length > 0 ? (
            <div className="flex flex-1 flex-wrap items-center justify-center gap-1 rounded-xl border border-dashed border-gray-200 bg-white px-2 py-1 lg:justify-start">
              <span className="hidden px-2 text-[11px] font-medium tracking-wide text-gray-400 lg:inline">
                二级目录
              </span>
              <div className="hidden h-4 w-px bg-gray-200 lg:block" />
              {secondaryOptions.map((option) => (
                <button
                  key={option.key}
                  onClick={() => handleTypeChange(option.key)}
                  className={`rounded-lg px-3 py-1.5 text-center text-xs font-medium transition-all ${
                    selectedType === option.key
                      ? "bg-gray-100 text-gray-900"
                      : "text-gray-500 hover:bg-gray-50 hover:text-gray-800"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="hidden flex-1 items-center justify-end text-xs font-medium text-gray-400 lg:flex">
              共 {filteredProducts.length} 个产品
            </div>
          )}
        </div>
      </div>

      {/* 产品网格展示 */}
      <AnimatePresence mode={enableListMotion ? "popLayout" : "sync"}>
        {filteredProducts.length === 0 ? (
          <motion.div
            initial={enableListMotion ? { opacity: 0, y: 10 } : false}
            animate={enableListMotion ? { opacity: 1, y: 0 } : undefined}
            className="text-center py-24 bg-gray-50 rounded-3xl border border-dashed border-gray-200"
          >
            <div className="bg-white w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm">
              <FilterX className="text-gray-300" size={24} />
            </div>
            <h3 className="text-gray-900 font-bold mb-1">未找到匹配产品</h3>
            <p className="text-gray-400 text-xs mb-6">尝试切换一级目录或二级目录</p>
            <button
              onClick={handleReset}
              className="px-6 py-2 bg-white border border-gray-200 rounded-full text-xs font-bold text-gray-600 hover:bg-gray-100 transition-colors"
            >
              重置所有筛选
            </button>
          </motion.div>
        ) : (
          <motion.div
            layout={enableListMotion}
            className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6 md:gap-8"
          >
            {filteredProducts.map((p) => {
              // 防止 null.id 错误：确保 p 和 p.id 存在
              if (!p || !p?.id) {
                return null;
              }

              return (
                <motion.div
                  key={p.id}
                  layout={enableListMotion}
                  initial={enableListMotion ? { opacity: 0, scale: 0.9 } : false}
                  animate={enableListMotion ? { opacity: 1, scale: 1 } : undefined}
                  exit={enableListMotion ? { opacity: 0, scale: 0.9 } : undefined}
                  transition={enableListMotion ? { duration: 0.2 } : undefined}
                >
                  {/* 传入签名后的数据到卡片 */}
                  <ProductCard product={p} />
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 底部备注 */}
      <motion.p
        initial={enableListMotion ? { opacity: 0 } : false}
        whileInView={enableListMotion ? { opacity: 1 } : undefined}
        className="text-center text-gray-400 text-[10px] mt-16 font-medium uppercase tracking-widest"
      >
        Tianjin Gangxintong Trading Co., Ltd. · Steel Information Platform
      </motion.p>
    </div>
  );
}
