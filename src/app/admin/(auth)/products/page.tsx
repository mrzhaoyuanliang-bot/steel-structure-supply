// src/app/admin/(auth)/products/page.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";

import { AdminProduct } from "./_components/ProductCard";
import MobileProductCard from "./_components/MobileProductCard";
import RowProductList from "./_components/RowProductList";

import { ParsedSpec, parseSpec } from "@/lib/specParser";
import { PRODUCT_CATALOG, getProductSelectGroups } from "@/lib/productCatalog";
import { getProductImageUrl } from "@/utils/image-utils";

// --- 类型定义 ---
type SpecMode = "simple" | "advanced";

// ✅ 高级模式：只保留两个输入框
// - main：主规格/型号（带钢：宽度；方矩管：40*40；圆管：2寸；C/Z：80*40*20）
// - thickness：厚度（2.0 / 2.5）
interface SpecAdvState {
  main: string;
  thickness: string;
}

// ✅ 小工具：判断是否是 blob: 预览 URL（ObjectURL）
function isBlobUrl(u: string | null | undefined) {
  return !!u && /^blob:/i.test(u);
}

// ✅ 小工具：在 next/image 里遇到坏链时给一个默认图（不影响上传，只影响显示）
const FALLBACK_IMG = "/images/default-product.webp";

/** ✅ 强制把任意输入（code 或 label）规范到 code */
function normalizeProductCode(input: unknown): string {
  const raw = input == null ? "" : String(input).trim();
  if (!raw) return "";

  // 已经是 code
  const byCode = PRODUCT_CATALOG.find((x) => x.code === raw);
  if (byCode) return byCode.code;

  // 是 label（中文）
  const byLabel = PRODUCT_CATALOG.find((x) => x.label === raw);
  if (byLabel) return byLabel.code;

  // 兜底：返回原值（可能是自定义 code）
  return raw;
}

/**
 * ✅ 高级模式（两段式）合成规格字符串：
 * - main="295" thickness="2.5" => "295*2.5"
 * - main="40*40" thickness="2.5" => "40*40*2.5"
 * - main="80*40*20" thickness="2" => "80*40*20*2"
 */
function buildSpecFromAdv(adv: SpecAdvState) {
  const main = (adv.main || "").trim();
  const t = (adv.thickness || "").trim();

  if (!main && !t) return "";
  if (main && !t) return main;
  if (!main && t) return t;

  // main + thickness
  return `${main}*${t}`;
}

/**
 * ✅ 从简单规格字符串“反推”到高级两段式：
 * - "80*40*20*2.0" => main="80*40*20", thickness="2.0"
 * - "295*2.5" => main="295", thickness="2.5"
 * - "Φ89*4" => main="Φ89", thickness="4"
 * - "5#21-22" => main="5#21-22", thickness=""
 */
function splitSpecToAdv(specStr: string): SpecAdvState {
  const s = (specStr || "").trim();
  if (!s) return { main: "", thickness: "" };

  const parts = s
    .split("*")
    .map((x) => x.trim())
    .filter(Boolean);

  if (parts.length <= 1) {
    return { main: s, thickness: "" };
  }

  const thickness = parts[parts.length - 1];
  const main = parts.slice(0, -1).join("*");
  return { main, thickness };
}

export default function AdminProductsPage() {
  const router = useRouter();
  const productSelectGroups = getProductSelectGroups();

  // ⭐ 引用文件输入框，替代 document.getElementById
  const mainImageInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // --- 状态管理 ---
  const [form, setForm] = useState({
    id: null as number | null,
    name: "",
    category: "", // ✅ 后端存 code（不在 UI 显示/编辑）
    spec: "",
    material: "",
    standard: "",
    origin: "",
    features: "",
    description: "",
  });

  const [mainImage, setMainImage] = useState<File | null>(null);
  const [gallery, setGallery] = useState<File[]>([]);
  const [galleryKeep, setGalleryKeep] = useState<string[]>([]);

  // 图片预览状态
  const [mainPreview, setMainPreview] = useState<string | null>(null);
  const [galleryPreviews, setGalleryPreviews] = useState<string[]>([]);

  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);

  // 规格双模式状态
  const [specMode, setSpecMode] = useState<SpecMode>("simple");
  const [specSimple, setSpecSimple] = useState<string>("");
  const [specAdv, setSpecAdv] = useState<SpecAdvState>({ main: "", thickness: "" });

  // 搜索 + 分页 + 排序
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("createdAt");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const pageSize = 6;

  // --- 数据获取 ---
  const fetchProducts = async (
    currentPage: number = page,
    currentSearch: string = search,
    append: boolean = false
  ) => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: currentPage.toString(),
        pageSize: pageSize.toString(),
      });
      if (currentSearch) params.append("search", currentSearch);
      params.append("sort", sort);
      params.append("order", order);

      const url = `/api/admin/products?${params.toString()}`;
      const res = await fetch(url, { cache: "no-store" });
      const data = await res.json();

      // 强力兜底：确保 data 结构安全
      const safeData = data && typeof data === "object" ? data : { ok: false, items: [], total: 0 };
      const safeItems = Array.isArray(safeData.items)
        ? safeData.items
        : Array.isArray(safeData.list)
          ? safeData.list
          : []; // 兜底其他可能字段名

      console.log("📦 API响应数据:", {
        ok: safeData.ok,
        itemsCount: safeItems.length,
        total: safeData.total,
        page: safeData.page,
        totalPages: safeData.totalPages,
        append,
      });

      if (safeData.ok) {
        console.log(
          "✅ 设置产品数组，数量:",
          safeItems.length,
          "总数:",
          safeData.total,
          "追加模式:",
          append
        );
        if (append) {
          setProducts((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const newItems = safeItems.filter((item) => !existingIds.has(item.id));
            return [...prev, ...newItems];
          });
        } else {
          setProducts(safeItems);
        }
        setTotalProducts(safeData.total || 0);
      } else {
        console.error("获取产品失败：", safeData.msg || "未知错误");
        if (!append) setProducts([]);
        setTotalProducts(0);
      }
    } catch (e) {
      console.error("❌ 获取产品失败：", e);
      if (!append) setProducts([]);
      setTotalProducts(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 监听页码变化，重新获取数据（加载更多）
  useEffect(() => {
    if (page > 1) {
      fetchProducts(page, search, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  // 监听搜索和排序变化，重新获取第一页数据
  useEffect(() => {
    setPage(1);
    fetchProducts(1, search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, sort, order]);

  // ⭐ 内存清理：组件卸载时释放所有 ObjectURL（只释放 blob:，不要释放 http(s)）
  useEffect(() => {
    return () => {
      if (isBlobUrl(mainPreview)) URL.revokeObjectURL(mainPreview!);
      galleryPreviews.forEach((url) => {
        if (isBlobUrl(url)) URL.revokeObjectURL(url);
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- 表单处理 ---
  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;

    // ✅ 选择产品名称时：自动写入 category(code)（不再显示给用户）
    if (name === "name") {
      const selected = PRODUCT_CATALOG.find((item) => item.label === value);
      if (selected) {
        setForm((prev) => ({
          ...prev,
          name: selected.label,
          category: selected.code, // ✅ 永远是 code
        }));
        return;
      }
    }

    setForm((prev) => ({ ...prev, [name]: value }));
  };

  // --- 图片处理 ---
  const handleMainImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (file) {
      if (isBlobUrl(mainPreview)) URL.revokeObjectURL(mainPreview!);
      setMainImage(file);
      setMainPreview(URL.createObjectURL(file));
    }
  };

  const removeMainImage = () => {
    setMainImage(null);
    if (isBlobUrl(mainPreview)) URL.revokeObjectURL(mainPreview!);
    setMainPreview(null);
    if (mainImageInputRef.current) mainImageInputRef.current.value = "";
  };

  const handleGalleryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files as FileList | null;
    const files: File[] = fileList ? Array.from(fileList) : [];
    const newPreviews = files.map((f) => URL.createObjectURL(f));
    setGallery((prev) => [...prev, ...files]);
    setGalleryPreviews((prev) => [...prev, ...newPreviews]);
  };

  const removeGalleryImage = (index: number) => {
    const previewIndex = index - galleryKeep.length;
    if (previewIndex >= 0) {
      const target = galleryPreviews[previewIndex];
      if (isBlobUrl(target)) URL.revokeObjectURL(target);
      setGallery((prev) => prev.filter((_, i) => i !== previewIndex));
      setGalleryPreviews((prev) => prev.filter((_, i) => i !== previewIndex));
    } else {
      setGalleryKeep((prev) => prev.filter((_, i) => i !== index));
    }

    if (gallery.length === 1 && galleryInputRef.current) {
      galleryInputRef.current.value = "";
    }
  };

  // ------------------------------------------------------------
  // ✅ 规格逻辑（重点修复：简单/高级互相切换不丢厚度）
  // ------------------------------------------------------------

  // 简单模式输入变化：同时同步高级两段式（main/thickness）
  const handleSpecSimpleChange = (value: string) => {
    setSpecSimple(value);

    // ✅ 同步到高级两段式（只做 split，不做“宽高口径”那套）
    const adv = splitSpecToAdv(value);
    setSpecAdv(adv);
  };

  // 高级模式输入变化：实时合成 specSimple（保证切回简单不丢厚度）
  const handleSpecAdvChange = (field: keyof SpecAdvState, value: string) => {
    setSpecAdv((prev) => {
      const next = { ...prev, [field]: value };
      const combined = buildSpecFromAdv(next);
      setSpecSimple(combined); // ✅ 关键：永远把简单字符串同步起来
      return next;
    });
  };

  // 切换到简单模式：直接使用当前 specSimple（已同步）
  const switchToSimple = () => {
    setSpecMode("simple");
    // specSimple 已经由高级模式同步好了，这里不用再 parse
  };

  // 切换到高级模式：从 specSimple 反推两段式
  const switchToAdvanced = () => {
    setSpecMode("advanced");
    const adv = splitSpecToAdv(specSimple);
    setSpecAdv(adv);
  };

  // --- 提交保存 ---
  const handleSubmit = async () => {
    if (!form.name || !form.category || !form.material) {
      alert("请填写完整的基本信息（名称、材质）");
      return;
    }

    // ✅ 再兜底一次：category 强制 normalize 成 code
    const categoryCode = normalizeProductCode(form.category);

    // ✅ 最终规格字符串：无论当前模式是什么，都以 specSimple 为准（高级已同步）
    const finalSpecString = (specSimple || "").trim();

    // ✅ spec_json：用 parseSpec 解析 + raw 保底
    // 你的 unifiedSnapshot.ts 将来可以优先读 raw，再按需解析
    const parsed = parseSpec(finalSpecString);
    const specJson: ParsedSpec & { raw?: string | null } = { ...parsed, raw: finalSpecString || null };

    const formData = new FormData();
    const nextForm = { ...form, category: categoryCode, spec: finalSpecString };

    Object.entries(nextForm).forEach(([key, value]) => {
      if (value !== null && value !== "") {
        formData.append(key, String(value));
      }
    });

    formData.append("spec_json", JSON.stringify(specJson));

    formData.append("gallery_keep", JSON.stringify(galleryKeep));

    if (mainImage) formData.append("mainImage", mainImage);
    gallery.forEach((file) => formData.append("gallery", file));

    setLoading(true);
    const method = editing ? "PUT" : "POST";
    const url = `/api/admin/products${editing ? `/${form.id}` : ""}`;

    try {
      const res = await fetch(url, { method, body: formData });
      const data = await res.json();

      if (res.ok && data.ok !== false) {
        alert(editing ? "✅ 产品已更新！" : "✅ 产品已保存！");
        resetForm();
        fetchProducts();
      } else {
        alert(data.msg || "❌ 保存失败");
      }
    } catch (err) {
      console.error("保存失败：", err);
      alert("网络错误，保存失败");
    } finally {
      setLoading(false);
    }
  };

  // --- 重置表单 ---
  const resetForm = () => {
    if (isBlobUrl(mainPreview)) URL.revokeObjectURL(mainPreview!);
    galleryPreviews.forEach((url) => {
      if (isBlobUrl(url)) URL.revokeObjectURL(url);
    });

    setForm({
      id: null,
      name: "",
      category: "",
      spec: "",
      material: "",
      standard: "",
      origin: "",
      features: "",
      description: "",
    });
    setMainImage(null);
    setGallery([]);
    setGalleryKeep([]);
    setMainPreview(null);
    setGalleryPreviews([]);
    setEditing(false);

    if (mainImageInputRef.current) mainImageInputRef.current.value = "";
    if (galleryInputRef.current) galleryInputRef.current.value = "";

    setSpecMode("simple");
    setSpecSimple("");
    setSpecAdv({ main: "", thickness: "" });
  };

  // --- 编辑回填 ---
  const handleEdit = (product: AdminProduct) => {
    const productMeta: AdminProduct & { productType?: string | null } = product;
    setForm({
      id: product.id,
      name: product.name || "",
      // ✅ 回填时也 normalize（防止历史数据为 label）
      category: normalizeProductCode(productMeta.category || productMeta.productType || ""),
      spec: product.spec || "",
      material: product.material || "",
      standard: product.standard || "",
      origin: product.origin || "",
      features: product.features || "",
      description: product.description || "",
    });

    // 编辑回填主图预览：优先使用缩略图，回退到主图
    const mainPreviewUrl = getProductImageUrl(product);
    setMainPreview(mainPreviewUrl);
    setGalleryKeep(Array.isArray(product.gallery) ? product.gallery : []);
    setGalleryPreviews([]);

    const specStr = product.spec || "";
    const specJson = product.spec_json || null;

    // ✅ 简单字符串优先：spec_json.raw > spec
    const raw =
      specJson &&
      typeof specJson === "object" &&
      "raw" in specJson &&
      (specJson as { raw?: unknown }).raw
        ? String((specJson as { raw?: unknown }).raw)
        : specStr;

    setSpecSimple(raw);
    setSpecAdv(splitSpecToAdv(raw));
    setSpecMode("simple"); // 进入编辑默认简单模式（你也可以改为 advanced）

    setEditing(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // --- 删除产品 ---
  const handleDelete = async (id: number, name: string) => {
    if (!confirm(`确定要删除「${name}」吗？`)) return;
    try {
      const res = await fetch(`/api/admin/products/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (res.ok && data.ok !== false) {
        alert("✅ 产品已删除");
        fetchProducts();
      } else {
        alert(data.msg || "❌ 删除失败");
      }
    } catch (err) {
      console.error("删除失败:", err);
      alert("网络错误");
    }
  };

  // --- 打开矩阵：✅ 统一 code 入口 ---
  const handleOpenMatrix = async (product: AdminProduct) => {
    const productMeta: AdminProduct & { productType?: string | null } = product;
    // 1) 优先用 productType（最靠谱）
    const rawType = (productMeta.productType || "").toString().trim();
    let productType = normalizeProductCode(rawType);

    // 2) 兜底：用 category（如果历史上塞过 code）
    if (!productType) {
      const rawCategory = productMeta.category;
      productType = normalizeProductCode(rawCategory);
    }

    // 3) 兜底：用 name 反查目录 code
    if (!productType) {
      const byName = PRODUCT_CATALOG.find((x) => x.label === product.name);
      productType = byName?.code || "";
    }

    if (!productType) {
      alert("未绑定产品类别（code），无法查看矩阵");
      return;
    }

    try {
      // ✅ 查“是否存在基础价”，用 latest=1 + take=1（你后端支持哪个就用哪个）
      const url = `/api/admin/base-prices?productType=${encodeURIComponent(productType)}&latest=1&take=1`;
      const res = await fetch(url, { cache: "no-store" });
      const json = await res.json();

      const first = Array.isArray(json.items) ? json.items[0] : null;
      const basePriceId = first?.id ? Number(first.id) : NaN;

      if (!Number.isFinite(basePriceId) || basePriceId <= 0) {
        alert("该产品暂无基础价配置");
        return;
      }

      router.push(`/admin/spec-preview/${basePriceId}`);
    } catch (e) {
      console.error("[openMatrix] failed:", e);
      alert("查询基础价失败，请稍后重试");
    }
  };

  // --- 分页计算 ---
  const safeProducts = Array.isArray(products) ? products : [];
  const totalPages = Math.max(1, Math.ceil(totalProducts / pageSize));
  const hasMore = page < totalPages;
  const isLoadingMore = loading && page > 1;

  console.log("📄 分页计算:", {
    totalPages,
    currentPage: page,
    totalProducts,
    currentItemCount: safeProducts.length,
    hasMore,
  });

  // --- 渲染 ---
  return (
    <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
      {/* 左侧：编辑区 */}
      <div className="bg-white rounded-xl shadow-md p-6 border border-gray-100">
        <h1 className="text-xl font-semibold mb-6">
          {editing ? "✏️ 编辑产品" : "🧱 产品信息管理"}
        </h1>

        {/* ✅ 按你的要求：不显示 code / 类型分类输入框（系统自动匹配） */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <select
            name="name"
            value={form.name}
            onChange={handleInputChange}
            className="border rounded-md p-2 w-full text-sm"
          >
            <option value="">请选择产品名称</option>
            {productSelectGroups.flatMap((group, groupIndex) => [
              <option key={`group-${group.group}`} value="" disabled>
                {`──── ${group.group} ────`}
              </option>,
              ...group.list.map((item) => (
                <option key={item.code} value={item.label}>
                  {item.label}
                </option>
              )),
              ...(groupIndex < productSelectGroups.length - 1
                ? [
                    <option key={`divider-${group.group}`} value="" disabled>
                      ──────────────────
                    </option>,
                  ]
                : []),
            ])}
          </select>

          <input
            name="material"
            value={form.material}
            onChange={handleInputChange}
            className="border rounded-md p-2 w-full text-sm"
            placeholder="材质 (如 Q235B)"
          />

          <input
            name="standard"
            value={form.standard}
            onChange={handleInputChange}
            className="border rounded-md p-2 w-full text-sm"
            placeholder="执行标准 (如 GB/T 3091)"
          />

          <input
            name="origin"
            value={form.origin}
            onChange={handleInputChange}
            className="border rounded-md p-2 w-full text-sm"
            placeholder="产地"
          />
        </div>

        {/* 规格双模式模块 */}
        <div className="mt-4 border rounded-md p-3 bg-gray-50">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold">规格设置</span>
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={switchToSimple}
                className={`px-2 py-1 rounded border ${
                  specMode === "simple"
                    ? "bg-black text-white border-black"
                    : "bg-white border-gray-300"
                }`}
              >
                简易模式
              </button>
              <button
                type="button"
                onClick={switchToAdvanced}
                className={`px-2 py-1 rounded border ${
                  specMode === "advanced"
                    ? "bg-black text-white border-black"
                    : "bg-white border-gray-300"
                }`}
              >
                专业模式
              </button>
            </div>
          </div>

          {specMode === "simple" ? (
            <div className="space-y-2">
              <input
                value={specSimple}
                onChange={(e) => handleSpecSimpleChange(e.target.value)}
                className="border rounded-md p-2 w-full text-sm"
                placeholder="例如：295*2.5、40*40*2.5、80*40*20*2.0、Φ89*4、5#21-22"
              />
              <p className="text-[11px] text-gray-500">
                简易模式适合直接粘贴完整规格；系统会写入 spec_json.raw，供后续统一解析。
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {/* ✅ 只保留两个输入框 */}
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={specAdv.main}
                  onChange={(e) => handleSpecAdvChange("main", e.target.value)}
                  className="border rounded-md p-2 w-full text-sm"
                  placeholder="主规格/型号（如 295 / 40*40 / 80*40*20 / 2寸）"
                />
                <input
                  value={specAdv.thickness}
                  onChange={(e) => handleSpecAdvChange("thickness", e.target.value)}
                  className="border rounded-md p-2 w-full text-sm"
                  placeholder="厚度（如 2.0 / 2.5）"
                />
              </div>

              <p className="text-[11px] text-gray-500">
                两段式：主规格 / 型号 + 厚度（切回简易不会丢厚度）
              </p>

              <div className="mt-1 bg-white px-2 py-1 text-[11px] text-gray-600 border rounded">
                预览：{specSimple || "（未填写）"}
              </div>
            </div>
          )}
        </div>

        <input
          name="features"
          value={form.features}
          onChange={handleInputChange}
          className="border rounded-md p-2 w-full mt-4 text-sm"
          placeholder="产品特性"
        />
        <textarea
          name="description"
          value={form.description}
          onChange={handleInputChange}
          className="border rounded-md p-2 w-full h-32 resize-none mt-4 text-sm"
          placeholder="详细描述..."
        />

        {/* 图片上传区域 */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* 主图 */}
          <div>
            <h3 className="block text-sm font-semibold mb-2">主图上传</h3>
            <input
              ref={mainImageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleMainImageChange}
            />
            {!mainPreview ? (
              <button
                type="button"
                className="px-4 py-2 rounded-md border border-gray-300 text-sm hover:bg-gray-50"
                onClick={() => mainImageInputRef.current?.click()}
              >
                选择主图
              </button>
            ) : (
              <div className="relative inline-block mt-2 rounded-xl overflow-hidden border">
                <Image
                  src={mainPreview || FALLBACK_IMG}
                  alt="主图"
                  width={260}
                  height={260}
                  className="object-cover"
                  onError={(e) => {
                    const img = e.currentTarget as HTMLImageElement;
                    if (img?.src && img.src !== FALLBACK_IMG) img.src = FALLBACK_IMG;
                  }}
                />
                <button
                  type="button"
                  onClick={removeMainImage}
                  className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center"
                >
                  ×
                </button>
              </div>
            )}
          </div>

          {/* 附图 */}
          <div>
            <h3 className="block text-sm font-semibold mb-2">附图上传</h3>
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleGalleryChange}
            />
            {galleryKeep.length === 0 && galleryPreviews.length === 0 && (
              <button
                type="button"
                className="px-4 py-2 rounded-md border border-gray-300 text-sm hover:bg-gray-50"
                onClick={() => galleryInputRef.current?.click()}
              >
                选择附图
              </button>
            )}
            {galleryKeep.length + galleryPreviews.length > 0 && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                {[...galleryKeep, ...galleryPreviews].map((src, i) => (
                  <div
                    key={i}
                    className="relative w-full aspect-[4/3] rounded-xl overflow-hidden border bg-gray-50"
                  >
                    <Image
                      src={src || FALLBACK_IMG}
                      alt={`附图 ${i}`}
                      fill
                      className="object-cover"
                      onError={(e) => {
                        const img = e.currentTarget as HTMLImageElement;
                        if (img?.src && img.src !== FALLBACK_IMG) img.src = FALLBACK_IMG;
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => removeGalleryImage(i)}
                      className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center"
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="w-full aspect-[4/3] rounded-xl border border-dashed flex items-center justify-center text-gray-400 hover:bg-gray-50"
                >
                  +
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 底部按钮 */}
        <div className="mt-8 flex gap-4">
          <button
            onClick={handleSubmit}
            disabled={loading}
            className="bg-black text-white px-4 py-2 rounded-md hover:bg-gray-800 text-sm disabled:opacity-50"
          >
            {loading ? "处理中..." : editing ? "💾 更新产品" : "💾 保存产品"}
          </button>
          {editing && (
            <button
              onClick={resetForm}
              className="bg-gray-100 px-4 py-2 rounded-md hover:bg-gray-200 text-sm"
            >
              取消编辑
            </button>
          )}
        </div>
      </div>

      {/* 右侧：列表区 */}
      <div className="bg-white rounded-xl shadow-md border border-gray-100 relative flex flex-col h-full">
        {/* 桌面端：完整布局 */}
        <div className="hidden lg:block">
          <div className="p-6 border-b border-gray-100">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold whitespace-nowrap">🗂 产品列表</h2>
              <div className="flex gap-2 items-center">
                <input
                  type="text"
                  placeholder="🔍 搜索名称 / 规格 / material"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="border rounded-md px-3 py-1 text-sm w-40 whitespace-nowrap"
                />
                <select
                  value={`${sort}-${order}`}
                  onChange={(e) => {
                    const [newSort, newOrder] = e.target.value.split("-") as [
                      string,
                      "asc" | "desc",
                    ];
                    setSort(newSort);
                    setOrder(newOrder);
                  }}
                  className="border rounded-md px-2 py-1 text-sm whitespace-nowrap"
                >
                  <option value="createdAt-desc">创建时间 ↓</option>
                  <option value="createdAt-asc">创建时间 ↑</option>
                  <option value="name-asc">名称 A-Z</option>
                  <option value="name-desc">名称 Z-A</option>
                  <option value="spec-asc">规格 A-Z</option>
                  <option value="spec-desc">规格 Z-A</option>
                </select>
                <button
                  onClick={() => {
                    setPage(1);
                    setProducts([]);
                    fetchProducts(1, search, false);
                  }}
                  className="px-3 py-1 bg-gray-100 text-sm rounded hover:bg-gray-200 whitespace-nowrap"
                >
                  刷新
                </button>
              </div>
            </div>
          </div>

          <div className="flex-1 p-6 overflow-hidden">
            {loading && safeProducts.length === 0 ? (
              <p className="text-gray-400 text-sm">加载中...</p>
            ) : safeProducts.length === 0 ? (
              <p className="text-gray-400 text-sm">暂无数据</p>
            ) : (
              <>
                <div className="max-h-[600px] overflow-y-auto pr-2">
                  <RowProductList
                    products={safeProducts}
                    onEdit={handleEdit}
                    onDelete={handleDelete}
                    onOpenMatrix={handleOpenMatrix}
                  />
                </div>

                <div className="flex justify-between items-center mt-4 text-sm text-gray-500">
                  <span>
                    共 {totalProducts} 条 · 已加载 {safeProducts.length} 条
                  </span>
                  <button
                    disabled={!hasMore || isLoadingMore}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-4 py-2 border rounded disabled:opacity-50 bg-black text-white hover:bg-gray-800"
                  >
                    {isLoadingMore ? "加载中..." : hasMore ? "加载更多" : "已全部加载"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* 移动端：mobile-first 布局 */}
        <div className="lg:hidden flex flex-col h-full">
          {/* 移动端头部 */}
          <div className="p-4 border-b border-gray-100 bg-white sticky top-0 z-10">
            <div className="flex items-center justify-between mb-3 gap-2">
              <h1 className="text-lg font-semibold text-gray-900 whitespace-nowrap">产品列表</h1>
              <button
                onClick={() => {
                  setPage(1);
                  setProducts([]);
                  fetchProducts(1, search, false);
                }}
                className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors whitespace-nowrap flex-shrink-0"
              >
                <svg
                  className="w-5 h-5 flex-shrink-0"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 15m0-2A8.001 8.001 0 00-15.356 2H4"
                  />
                </svg>
              </button>
            </div>

            {/* 移动端搜索框 */}
            <div className="w-full">
              <input
                type="text"
                placeholder="搜索产品名称、规格..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 whitespace-nowrap"
              />
            </div>
          </div>

          {/* 移动端列表 */}
          <div className="flex-1 overflow-y-auto p-4">
            {loading && safeProducts.length === 0 ? (
              <div className="flex justify-center items-center h-32">
                <p className="text-gray-400 text-sm">加载中...</p>
              </div>
            ) : safeProducts.length === 0 ? (
              <div className="flex justify-center items-center h-32">
                <p className="text-gray-400 text-sm">暂无数据</p>
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  {safeProducts.map((p) => (
                    <MobileProductCard
                      key={p.id}
                      product={p}
                      onEdit={() => handleEdit(p)}
                      onDelete={() => handleDelete(p.id, p.name)}
                      onStats={() => {
                        /* 移动端统计功能 */
                      }}
                      onMatrix={() => handleOpenMatrix(p)}
                    />
                  ))}
                </div>

                {/* 移动端分页 */}
                <div className="flex justify-between items-center mt-4 p-4 border-t border-gray-100 bg-white">
                  <span className="text-sm text-gray-600">已加载 {safeProducts.length} 条</span>
                  <button
                    disabled={!hasMore || isLoadingMore}
                    onClick={() => setPage(page + 1)}
                    className="px-4 py-2 text-sm border border-gray-300 rounded disabled:opacity-50 disabled:bg-gray-100 bg-blue-600 text-white hover:bg-blue-700"
                  >
                    {isLoadingMore ? "加载中..." : hasMore ? "加载更多" : "已全部加载"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

    </div>
  );
}
