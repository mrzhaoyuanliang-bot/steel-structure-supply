"use client";

import { useMemo, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import ProductCard from "@/components/ProductCard";
import useSearchBehavior from "@/hooks/useSearchBehavior";
import { Search, TrendingUp, FilterX, MousePointer2 } from "lucide-react";
import {
  getProductBrowseCategories,
  getProductBrowseCategory,
  type ProductBrowseCategory,
} from "@/lib/productCatalog";
// ✅ 引入规格翻转工具，确保搜 2.5*335 能出 335*2.5
import { getSpecVariants } from "@/utils/spec-helper";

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
};

const TYPE_KEYWORDS: Record<string, string[]> = {
  strip_hot: ["strip_hot", "热轧带钢", "热带"],
  strip_galvanized: ["strip_galvanized", "镀锌带钢"],
  coil_galvanized: ["coil_galvanized", "镀锌卷板", "镀锌卷钢"],
  coil_color: ["coil_color", "彩涂卷", "彩涂卷钢"],
  c_steel: ["c_steel", "z_steel", "c型钢", "z型钢", "c/z", "c/z 型钢"],
};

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

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<ProductBrowseCategory>(initialCategory);

  const handleCategoryChange = useCallback(
    (cat: ProductBrowseCategory) => {
      setSelectedCategory(cat);
      const next = new URLSearchParams(searchParams.toString());
      if (cat === "全部") next.delete("category");
      else next.set("category", cat);
      if (typeFilter) next.delete("type");
      const query = next.toString();
      router.replace(query ? `/products?${query}` : "/products");
    },
    [router, searchParams, typeFilter]
  );

  // 引入原有埋点追踪钩子
  const { trackSearchInput, trackSearchSubmit } = useSearchBehavior();

  /**
   * 🔍 核心逻辑：智能搜索 + 多重过滤
   * 支持：规格双向匹配、多关键词匹配、分类过滤
   */
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const searchTerms = query.split(/\s+/); // 支持空格分隔多词搜索
    const searchVariants = getSpecVariants(query); // 规格翻转变体

    return initialProducts.filter((p) => {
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
      const matchType = matchProductTypeFilter(p, typeFilter);

      // 2. 搜索内容匹配逻辑
      const productName = (p.name || "").toLowerCase();
      const productSpec = (p.spec || "").toLowerCase();
      const productType = String(p.category || "").toLowerCase();

      const matchSearch =
        !query ||
        // 逻辑 A：产品名或规格包含完整搜索词
        productName.includes(query) ||
        productSpec.includes(query) ||
        // 逻辑 B：规格翻转匹配 (搜 2.5*335 命中 335*2.5)
        searchVariants.some((v) => productSpec.includes(v.toLowerCase())) ||
        // 逻辑 C：多词共同命中 (搜 "带钢 335")
        searchTerms.every(
          (term) =>
            productName.includes(term) || productSpec.includes(term) || productType.includes(term)
        );

      return matchCategory && matchType && matchSearch;
    });
  }, [initialProducts, search, selectedCategory, typeFilter]);

  // 重置操作
  const handleReset = useCallback(() => {
    setSearch("");
    setSelectedCategory("全部");
    if (typeFilter || categoryFilterRaw) router.replace("/products");
  }, [router, typeFilter, categoryFilterRaw]);

  return (
    <div className="container mx-auto px-4 pt-6 pb-12">
      {/* 顶部标题：增加视觉层次与动态效果 */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="text-center sm:text-left">
          <motion.h1
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="text-2xl font-black tracking-tight text-gray-900 md:text-3xl"
          >
            产品中心
          </motion.h1>
          <p className="mt-1.5 flex items-center justify-center gap-1.5 text-sm text-gray-500 sm:justify-start">
            <MousePointer2 size={13} className="text-gray-400" />
            实时现货库存 · 规格镜像识别已开启 · 价格每日更新
          </p>
        </div>
        <Link
          href="/prices"
          className="group mx-auto flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-lg shadow-blue-200 transition-all hover:bg-blue-700 sm:mx-0"
        >
          <TrendingUp size={16} className="group-hover:scale-110 transition-transform" />
          进入智能调价系统
        </Link>
      </div>

      {/* 工具栏：整合搜索与过滤 */}
      <div className="bg-white border border-gray-100 rounded-3xl shadow-sm p-2 mb-10 ring-4 ring-gray-50/50">
        <div className="flex flex-col md:flex-row md:items-center gap-2">
          {/* 分类切换：增加微动效 */}
          <div className="flex flex-wrap gap-1 p-1 bg-gray-50 rounded-2xl">
            {browseCategories.map((cat) => (
              <button
                key={cat}
                onClick={() => handleCategoryChange(cat)}
                className={`px-5 py-2 rounded-xl text-sm font-bold transition-all ${
                  selectedCategory === cat
                    ? "bg-white text-gray-900 shadow-sm scale-[1.02]"
                    : "text-gray-500 hover:text-gray-800"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* 搜索框：增强交互提示 */}
          <div className="relative flex-1 group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 group-focus-within:text-blue-500 transition-colors" />
            <input
              type="text"
              placeholder="搜规格(如335*2.5)、品名或产地..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                trackSearchInput(e.target.value); // 保留原有追踪功能
              }}
              onKeyDown={(e) => e.key === "Enter" && trackSearchSubmit(search, selectedCategory)}
              className="w-full pl-11 pr-4 py-3 bg-gray-50 border-none rounded-2xl text-sm font-medium focus:bg-white focus:ring-2 focus:ring-blue-100 transition-all outline-none"
            />
          </div>
        </div>
      </div>

      {/* 产品网格展示 */}
      <AnimatePresence mode="popLayout">
        {filteredProducts.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-24 bg-gray-50 rounded-3xl border border-dashed border-gray-200"
          >
            <div className="bg-white w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm">
              <FilterX className="text-gray-300" size={24} />
            </div>
            <h3 className="text-gray-900 font-bold mb-1">未找到匹配产品</h3>
            <p className="text-gray-400 text-xs mb-6">尝试更换搜索词，或尝试翻转规格顺序</p>
            <button
              onClick={handleReset}
              className="px-6 py-2 bg-white border border-gray-200 rounded-full text-xs font-bold text-gray-600 hover:bg-gray-100 transition-colors"
            >
              重置所有筛选
            </button>
          </motion.div>
        ) : (
          <motion.div
            layout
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
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.2 }}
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
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        className="text-center text-gray-400 text-[10px] mt-16 font-medium uppercase tracking-widest"
      >
        Tianjin Gangxintong Trading Co., Ltd. · Steel Information Platform
      </motion.p>
    </div>
  );
}
