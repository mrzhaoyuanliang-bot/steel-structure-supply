// src/app/admin/(auth)/products/page.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ImagePlus, RefreshCw, Trash2, Upload } from "lucide-react";

import { AdminProduct } from "./_components/ProductCard";
import MobileProductCard from "./_components/MobileProductCard";
import RowProductList from "./_components/RowProductList";

import { ParsedSpec, parseSpec } from "@/lib/specParser";
import {
  PRODUCT_CATALOG,
  getParseStrategy,
  getProductCategory,
  getProductSelectGroups,
  resolveProductCode,
} from "@/lib/productCatalog";
import { getProductImageUrl } from "@/utils/image-utils";

// --- 类型定义 ---
type SpecMode = "simple" | "advanced";
type AdvancedSpecKind =
  | "widthThickness"
  | "sizeThickness"
  | "modelThickness"
  | "diameterThickness"
  | "simpleOnly";

// ✅ 高级模式：只保留两个输入框
// - main：主规格/型号（带钢：宽度；方矩管：40*40；圆管：2寸；C/Z：80*40*20）
// - thickness：厚度（2.0 / 2.5）
interface SpecAdvState {
  main: string;
  thickness: string;
}

type AdvancedSpecConfig = {
  kind: AdvancedSpecKind;
  supported: boolean;
  summary: string;
  mainLabel: string;
  mainPlaceholder: string;
  thicknessLabel: string;
  thicknessPlaceholder: string;
  disabledReason?: string;
};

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

  const resolved = resolveProductCode(raw);
  if (resolved) return resolved;

  // 已经是 code
  const byCode = PRODUCT_CATALOG.find((x) => x.code === raw);
  if (byCode) return byCode.code;

  // 是 label（中文）
  const byLabel = PRODUCT_CATALOG.find((x) => x.label === raw);
  if (byLabel) return byLabel.code;

  // 兜底：返回原值（可能是自定义 code）
  return raw;
}

function getAdvancedSpecConfig(productCode: string): AdvancedSpecConfig {
  const code = normalizeProductCode(productCode);
  const product = PRODUCT_CATALOG.find((item) => item.code === code);
  const strategy = getParseStrategy(code);
  const label = product?.label || "";

  if (strategy === "WT") {
    return {
      kind: "widthThickness",
      supported: true,
      summary: "专业模式按“宽度 + 厚度”录入。",
      mainLabel: label.includes("扁钢") ? "宽度" : "宽度",
      mainPlaceholder: label.includes("扁钢") ? "宽度（如 40）" : "宽度（如 295 / 1000）",
      thicknessLabel: "厚度",
      thicknessPlaceholder: "厚度（如 2.5 / 0.5）",
    };
  }

  if (strategy === "AB_C") {
    return {
      kind: "sizeThickness",
      supported: true,
      summary: "专业模式按“宽*高 + 厚度”录入。",
      mainLabel: "宽*高",
      mainPlaceholder: "宽*高（如 40*40 / 40*60）",
      thicknessLabel: "厚度",
      thicknessPlaceholder: "厚度（如 2.0 / 2.5）",
    };
  }

  if (strategy === "MODEL_THICKNESS") {
    return {
      kind: "modelThickness",
      supported: true,
      summary: "专业模式按“型号 + 厚度”录入。",
      mainLabel: "型号",
      mainPlaceholder: "型号（如 80*40*20）",
      thicknessLabel: "厚度",
      thicknessPlaceholder: "厚度（如 2.0 / 2.5）",
    };
  }

  if (strategy === "MAX_MIN") {
    return {
      kind: "diameterThickness",
      supported: true,
      summary: "专业模式按“口径/外径 + 厚度”录入。",
      mainLabel: "口径/外径",
      mainPlaceholder: "口径/外径（如 Φ89 / 2寸 / 219）",
      thicknessLabel: "厚度",
      thicknessPlaceholder: "厚度（如 2.5 / 4 / 6）",
    };
  }

  return {
    kind: "simpleOnly",
    supported: false,
    summary: "该品类规格口径不适合拆成厚度字段，默认使用简易模式。",
    mainLabel: "规格",
    mainPlaceholder: "完整规格（如 5#21-22 / 10# / H 型钢规格）",
    thicknessLabel: "厚度",
    thicknessPlaceholder: "不适用",
    disabledReason: "该品类默认使用简易模式",
  };
}

function isNumericText(value: string) {
  return /^\d+(?:\.\d+)?$/.test(value.trim());
}

function splitSpecToAdvByKind(specStr: string, kind: AdvancedSpecKind): SpecAdvState {
  const fallback = splitSpecToAdv(specStr);
  const s = (specStr || "").trim();
  if (!s || kind === "simpleOnly") return fallback;

  const parts = s
    .split("*")
    .map((x) => x.trim())
    .filter(Boolean);

  if (parts.length !== 2) return fallback;

  const [first, second] = parts;
  const firstNum = Number(first.replace(/^Φ/i, ""));
  const secondNum = Number(second.replace(/^Φ/i, ""));
  const firstIsNumber = isNumericText(first.replace(/^Φ/i, ""));
  const secondIsNumber = isNumericText(second.replace(/^Φ/i, ""));

  if (
    (kind === "widthThickness" || kind === "diameterThickness") &&
    firstIsNumber &&
    secondIsNumber &&
    firstNum > 0 &&
    firstNum <= 20 &&
    secondNum >= 30
  ) {
    return { main: second, thickness: first };
  }

  return fallback;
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
  const [removeExistingMainImage, setRemoveExistingMainImage] = useState(false);
  const [gallery, setGallery] = useState<File[]>([]);
  const [galleryKeep, setGalleryKeep] = useState<string[]>([]);

  // 图片预览状态
  const [mainPreview, setMainPreview] = useState<string | null>(null);
  const [galleryPreviews, setGalleryPreviews] = useState<string[]>([]);

  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<"list" | "form">("list");
  const [imagePanelOpen, setImagePanelOpen] = useState(false);

  // 规格双模式状态
  const [specMode, setSpecMode] = useState<SpecMode>("simple");
  const [specSimple, setSpecSimple] = useState<string>("");
  const [specAdv, setSpecAdv] = useState<SpecAdvState>({ main: "", thickness: "" });
  const advancedSpecConfig = getAdvancedSpecConfig(form.category);

  // 搜索 + 分页 + 排序
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("createdAt");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dataFilter, setDataFilter] = useState("all");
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
      params.append("category", categoryFilter);
      params.append("dataFilter", dataFilter);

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

      if (safeData.ok) {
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

  useEffect(() => {
    const nextConfig = getAdvancedSpecConfig(form.category);
    if (!nextConfig.supported && specMode === "advanced") {
      setSpecMode("simple");
    }
    setSpecAdv(splitSpecToAdvByKind(specSimple, nextConfig.kind));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.category]);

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
  }, [search, sort, order, categoryFilter, dataFilter]);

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
      setRemoveExistingMainImage(false);
      setMainPreview(URL.createObjectURL(file));
    }
  };

  const removeMainImage = () => {
    setMainImage(null);
    setRemoveExistingMainImage(true);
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

    // ✅ 同步到当前产品对应的专业字段
    const adv = splitSpecToAdvByKind(value, advancedSpecConfig.kind);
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
    if (!advancedSpecConfig.supported) {
      setSpecMode("simple");
      return;
    }
    setSpecMode("advanced");
    const adv = splitSpecToAdvByKind(specSimple, advancedSpecConfig.kind);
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
    const specJson: ParsedSpec & { raw?: string | null } = {
      ...parsed,
      raw: finalSpecString || null,
    };

    const formData = new FormData();
    const nextForm = { ...form, category: categoryCode, spec: finalSpecString };

    Object.entries(nextForm).forEach(([key, value]) => {
      if (value !== null && value !== "") {
        formData.append(key, String(value));
      }
    });

    formData.append("spec_json", JSON.stringify(specJson));

    formData.append("gallery_keep", JSON.stringify(galleryKeep));
    if (removeExistingMainImage) formData.append("remove_main_image", "1");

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
    setRemoveExistingMainImage(false);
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
    setMobilePanel("list");
    setImagePanelOpen(false);
  };

  const openCreateForm = () => {
    resetForm();
    setMobilePanel("form");
  };

  // --- 编辑回填 ---
  const handleEdit = (product: AdminProduct) => {
    const categoryCode = normalizeProductCode(product.productType || product.category || "");
    setForm({
      id: product.id,
      name: product.name || "",
      // ✅ 优先用 productType(code)，避免把中文 category 当作产品 code 提交回后端
      category: categoryCode,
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
    setRemoveExistingMainImage(false);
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
    setSpecAdv(splitSpecToAdvByKind(raw, getAdvancedSpecConfig(categoryCode).kind));
    setSpecMode("simple"); // 进入编辑默认简单模式（你也可以改为 advanced）

    setEditing(true);
    setImagePanelOpen(false);
    setMobilePanel("form");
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
    // 1) 优先用 productType（最靠谱）；旧数据没有 productType 时再从 category/name 反查具体 code。
    const productType =
      resolveProductCode(productMeta.productType) ||
      resolveProductCode(productMeta.category) ||
      resolveProductCode(product.name) ||
      "";

    if (!productType) {
      alert("未绑定产品类别（code），无法查看矩阵");
      return;
    }

    try {
      if (getProductCategory(productType) === "管材") {
        const res = await fetch("/api/admin/spec-json?list=suppliers", { cache: "no-store" });
        const json = await res.json();
        const first = Array.isArray(json.items)
          ? json.items.find(
              (item: { snapshotType?: string; productType?: string; basePriceId?: number }) =>
                item.snapshotType === "pipe" && item.productType === productType && item.basePriceId
            )
          : null;
        const snapshotId = first?.basePriceId ? Number(first.basePriceId) : NaN;

        if (!Number.isFinite(snapshotId) || snapshotId <= 0) {
          alert("该产品暂无价格快照数据");
          return;
        }

        router.push(
          `/admin/spec-preview/${snapshotId}?snapshotType=pipe&productType=${encodeURIComponent(
            productType
          )}&from=${encodeURIComponent("/admin/products")}`
        );
        return;
      }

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

      router.push(
        `/admin/spec-preview/${basePriceId}?from=${encodeURIComponent("/admin/products")}`
      );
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

  // --- 渲染 ---
  return (
    <div className="p-5 lg:p-6 grid grid-cols-1 lg:grid-cols-[520px_minmax(0,1fr)] xl:grid-cols-[520px_minmax(0,1fr)] gap-6 xl:gap-8">
      <div className="lg:hidden rounded-xl border border-gray-100 bg-white p-2 shadow-sm">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMobilePanel("list")}
            className={`h-10 rounded-lg text-sm font-semibold transition-colors ${
              mobilePanel === "list"
                ? "bg-gray-950 text-white"
                : "bg-gray-50 text-gray-700 hover:bg-gray-100"
            }`}
          >
            产品列表
          </button>
          <button
            type="button"
            onClick={openCreateForm}
            className={`h-10 rounded-lg text-sm font-semibold transition-colors ${
              mobilePanel === "form"
                ? "bg-gray-950 text-white"
                : "bg-gray-50 text-gray-700 hover:bg-gray-100"
            }`}
          >
            {editing ? "编辑表单" : "新增产品"}
          </button>
        </div>
      </div>

      {/* 左侧：编辑区 */}
      <div
        className={`bg-white rounded-xl shadow-sm p-5 xl:p-6 border border-gray-100 lg:sticky lg:top-6 self-start lg:block ${
          mobilePanel === "form" ? "block" : "hidden"
        }`}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-gray-950">
              {editing ? "编辑产品" : "产品信息管理"}
            </h1>
            <p className="mt-1 text-xs text-gray-500">维护产品基础信息、规格描述和展示图片。</p>
          </div>
          {editing && form.id ? (
            <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
              编辑 #{form.id}
            </span>
          ) : null}
        </div>

        {editing && (
          <div className="mb-5 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm text-blue-800">
            正在编辑：<span className="font-semibold">{form.name || "未命名产品"}</span>
          </div>
        )}

        <div className="space-y-6">
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-950">基础信息</h2>
              <span className="text-[11px] text-gray-400">名称、材质、标准、产地</span>
            </div>

            {/* ✅ 按你的要求：不显示 code / 类型分类输入框（系统自动匹配） */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <select
                name="name"
                value={form.name}
                onChange={handleInputChange}
                className="h-11 border border-gray-200 rounded-lg px-3 w-full text-sm focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none"
              >
                <option value="">请选择产品名称</option>
                {productSelectGroups.flatMap((group) => [
                  <option key={`group-${group.group}`} value={`__group_${group.group}`} disabled>
                    {`──── ${group.group} ────`}
                  </option>,
                  ...group.list.map((item) => (
                    <option key={item.code} value={item.label}>
                      {item.label}
                    </option>
                  )),
                ])}
              </select>

              <input
                name="material"
                value={form.material}
                onChange={handleInputChange}
                className="h-11 border border-gray-200 rounded-lg px-3 w-full text-sm focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none"
                placeholder="材质 (如 Q235B)"
              />

              <input
                name="standard"
                value={form.standard}
                onChange={handleInputChange}
                className="h-11 border border-gray-200 rounded-lg px-3 w-full text-sm focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none"
                placeholder="执行标准 (如 GB/T 3091)"
              />

              <input
                name="origin"
                value={form.origin}
                onChange={handleInputChange}
                className="h-11 border border-gray-200 rounded-lg px-3 w-full text-sm focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none"
                placeholder="产地"
              />
            </div>
          </section>

          <section className="border-t border-gray-100 pt-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-gray-950">规格信息</h2>
                <p className="mt-1 text-[11px] text-gray-500">
                  简易模式用于粘贴完整规格；专业模式会按当前产品类型拆分字段。
                </p>
              </div>
              <div className="flex shrink-0 gap-2 text-xs">
                <button
                  type="button"
                  onClick={switchToSimple}
                  className={`h-8 rounded-lg border px-3 font-semibold ${
                    specMode === "simple"
                      ? "bg-gray-950 text-white border-gray-950"
                      : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  简易
                </button>
                <button
                  type="button"
                  onClick={switchToAdvanced}
                  disabled={!advancedSpecConfig.supported}
                  title={advancedSpecConfig.disabledReason}
                  className={`h-8 rounded-lg border px-3 font-semibold ${
                    specMode === "advanced"
                      ? "bg-gray-950 text-white border-gray-950"
                      : !advancedSpecConfig.supported
                        ? "cursor-not-allowed border-gray-100 bg-gray-50 text-gray-300"
                        : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  专业
                </button>
              </div>
            </div>

            {specMode === "simple" ? (
              <div className="space-y-2">
                <input
                  value={specSimple}
                  onChange={(e) => handleSpecSimpleChange(e.target.value)}
                  className="h-11 border border-gray-200 rounded-lg px-3 w-full text-sm focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none"
                  placeholder="例如：295*2.5、40*40*2.5、80*40*20*2.0、Φ89*4、5#21-22"
                />
                <p className="text-[11px] text-gray-500">
                  {advancedSpecConfig.summary} 保存时会写入 spec_json.raw，供后续统一解析。
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-gray-500">
                      {advancedSpecConfig.mainLabel}
                    </span>
                    <input
                      value={specAdv.main}
                      onChange={(e) => handleSpecAdvChange("main", e.target.value)}
                      className="h-11 border border-gray-200 rounded-lg px-3 w-full text-sm focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none"
                      placeholder={advancedSpecConfig.mainPlaceholder}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-gray-500">
                      {advancedSpecConfig.thicknessLabel}
                    </span>
                    <input
                      value={specAdv.thickness}
                      onChange={(e) => handleSpecAdvChange("thickness", e.target.value)}
                      className="h-11 border border-gray-200 rounded-lg px-3 w-full text-sm focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none"
                      placeholder={advancedSpecConfig.thicknessPlaceholder}
                    />
                  </label>
                </div>

                <div className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-[11px] text-gray-600">
                  预览：{specSimple || "（未填写）"}
                </div>
              </div>
            )}
          </section>

          <section className="border-t border-gray-100 pt-5">
            <div className="mb-3">
              <h2 className="text-sm font-semibold text-gray-950">图文信息</h2>
              <p className="mt-1 text-[11px] text-gray-500">产品特性、详情描述、主图和附图。</p>
            </div>

            <input
              name="features"
              value={form.features}
              onChange={handleInputChange}
              className="h-11 border border-gray-200 rounded-lg px-3 w-full text-sm focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none"
              placeholder="产品特性"
            />
            <textarea
              name="description"
              value={form.description}
              onChange={handleInputChange}
              className="mt-4 border border-gray-200 rounded-lg p-3 w-full h-32 resize-none text-sm focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none"
              placeholder="详细描述..."
            />

            <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 text-xs text-gray-600">
                  <span className="font-semibold text-gray-800">图片：</span>
                  主图 {mainPreview ? "已设置" : "未设置"} · 附图{" "}
                  {galleryKeep.length + galleryPreviews.length} 张
                </div>
                <button
                  type="button"
                  onClick={() => setImagePanelOpen((open) => !open)}
                  className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 border border-gray-200 hover:bg-gray-100"
                >
                  {imagePanelOpen ? "收起图片" : "管理图片"}
                </button>
              </div>
            </div>

            {imagePanelOpen && (
              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-gray-900">主图</h3>
                    {mainPreview ? (
                      <button
                        type="button"
                        onClick={() => mainImageInputRef.current?.click()}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        替换
                      </button>
                    ) : null}
                  </div>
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
                      className="flex w-full aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 bg-gray-50 text-sm font-semibold text-gray-600 hover:bg-gray-100"
                      onClick={() => mainImageInputRef.current?.click()}
                    >
                      <ImagePlus className="h-6 w-6 text-gray-400" />
                      上传主图
                    </button>
                  ) : (
                    <div className="relative w-full aspect-[4/3] overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
                      <Image
                        src={mainPreview || FALLBACK_IMG}
                        alt="主图"
                        fill
                        sizes="(max-width: 768px) 100vw, 260px"
                        className="object-cover"
                        onError={(e) => {
                          const img = e.currentTarget as HTMLImageElement;
                          if (img?.src && img.src !== FALLBACK_IMG) img.src = FALLBACK_IMG;
                        }}
                      />
                      <button
                        type="button"
                        aria-label="移除主图"
                        onClick={removeMainImage}
                        className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/80"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-gray-900">附图</h3>
                    <span className="text-xs text-gray-500">
                      {galleryKeep.length + galleryPreviews.length} 张
                    </span>
                  </div>
                  <input
                    ref={galleryInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={handleGalleryChange}
                  />
                  {galleryKeep.length === 0 && galleryPreviews.length === 0 ? (
                    <button
                      type="button"
                      className="flex w-full aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 bg-gray-50 text-sm font-semibold text-gray-600 hover:bg-gray-100"
                      onClick={() => galleryInputRef.current?.click()}
                    >
                      <ImagePlus className="h-6 w-6 text-gray-400" />
                      上传附图
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      {[...galleryKeep, ...galleryPreviews].map((src, i) => (
                        <div
                          key={i}
                          className="relative w-full aspect-[4/3] rounded-xl overflow-hidden border border-gray-200 bg-gray-50"
                        >
                          <Image
                            src={src || FALLBACK_IMG}
                            alt={`附图 ${i}`}
                            fill
                            sizes="(max-width: 768px) 50vw, 130px"
                            className="object-cover"
                            onError={(e) => {
                              const img = e.currentTarget as HTMLImageElement;
                              if (img?.src && img.src !== FALLBACK_IMG) img.src = FALLBACK_IMG;
                            }}
                          />
                          <button
                            type="button"
                            aria-label={`移除附图 ${i + 1}`}
                            onClick={() => removeGalleryImage(i)}
                            className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/80"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => galleryInputRef.current?.click()}
                        className="flex w-full aspect-[4/3] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-gray-300 text-xs font-semibold text-gray-500 hover:bg-gray-50"
                      >
                        <ImagePlus className="h-5 w-5 text-gray-400" />
                        继续添加
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          <section className="sticky bottom-0 -mx-5 border-t border-gray-100 bg-white/95 px-5 pb-1 pt-4 backdrop-blur">
            <div className="flex gap-3">
              <button
                onClick={handleSubmit}
                disabled={loading}
                className="bg-black text-white px-5 py-2.5 rounded-lg hover:bg-gray-800 text-sm font-semibold disabled:opacity-50"
              >
                {loading ? "处理中..." : editing ? "更新产品" : "保存产品"}
              </button>
              {editing && (
                <button
                  onClick={resetForm}
                  className="bg-gray-100 px-5 py-2.5 rounded-lg hover:bg-gray-200 text-sm font-semibold text-gray-700"
                >
                  取消编辑
                </button>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* 右侧：列表区 */}
      <div
        className={`bg-white rounded-xl shadow-sm border border-gray-100 relative min-w-0 h-full lg:flex lg:flex-col ${
          mobilePanel === "list" ? "flex flex-col" : "hidden"
        }`}
      >
        {/* 桌面端：完整布局 */}
        <div className="hidden lg:block">
          <div className="sticky top-0 z-10 border-b border-gray-100 bg-white p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold whitespace-nowrap text-gray-950">产品列表</h2>
                <p className="mt-1 text-xs text-gray-500">共 {totalProducts} 条产品</p>
              </div>
              <button
                onClick={() => {
                  setPage(1);
                  setProducts([]);
                  fetchProducts(1, search, false);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-gray-100 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-200"
              >
                <RefreshCw className="h-4 w-4" />
                刷新
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2 min-[1180px]:grid-cols-2 2xl:grid-cols-[minmax(180px,1fr)_140px_140px_150px]">
              <input
                type="text"
                placeholder="🔍 搜索名称 / 规格 / 材质"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-10 min-w-0 border border-gray-200 rounded-lg px-3 text-sm focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none min-[1180px]:col-span-2 2xl:col-span-1"
              />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-10 min-w-0 border border-gray-200 rounded-lg px-2 text-sm focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none"
              >
                <option value="all">全部品类</option>
                <option value="main">主营/板卷</option>
                <option value="pipe">管材</option>
                <option value="profile">型钢</option>
                <option value="project">项目</option>
                <option value="other">其他</option>
              </select>
              <select
                value={dataFilter}
                onChange={(e) => setDataFilter(e.target.value)}
                className="h-10 min-w-0 border border-gray-200 rounded-lg px-2 text-sm focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none"
              >
                <option value="all">全部状态</option>
                <option value="missingImage">缺主图</option>
                <option value="missingSpec">缺规格</option>
                <option value="missingDescription">缺描述</option>
              </select>
              <select
                value={`${sort}-${order}`}
                onChange={(e) => {
                  const [newSort, newOrder] = e.target.value.split("-") as [string, "asc" | "desc"];
                  setSort(newSort);
                  setOrder(newOrder);
                }}
                className="h-10 min-w-0 border border-gray-200 rounded-lg px-2 text-sm focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none"
              >
                <option value="createdAt-desc">创建时间 ↓</option>
                <option value="createdAt-asc">创建时间 ↑</option>
                <option value="name-asc">名称 A-Z</option>
                <option value="name-desc">名称 Z-A</option>
                <option value="spec-asc">规格 A-Z</option>
                <option value="spec-desc">规格 Z-A</option>
              </select>
            </div>
          </div>

          <div className="flex-1 p-5 overflow-hidden">
            {loading && safeProducts.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 text-sm text-gray-500">
                <RefreshCw className="mb-3 h-5 w-5 animate-spin text-gray-400" />
                正在加载产品列表
              </div>
            ) : safeProducts.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 text-center">
                <p className="text-sm font-semibold text-gray-700">暂无匹配产品</p>
                <p className="mt-1 text-xs text-gray-500">可以调整搜索词、品类或数据状态。</p>
              </div>
            ) : (
              <>
                <div className="max-h-[600px] overflow-y-auto pr-2">
                  <RowProductList
                    products={safeProducts}
                    activeId={editing ? form.id : null}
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
                    className="px-4 py-2 border rounded-lg disabled:opacity-50 bg-black text-white hover:bg-gray-800 font-semibold"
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
              <div>
                <h1 className="text-lg font-semibold text-gray-900 whitespace-nowrap">产品列表</h1>
                <p className="text-xs text-gray-500">共 {totalProducts} 条产品</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="h-9 rounded-lg bg-gray-950 px-3 text-sm font-semibold text-white hover:bg-gray-800"
                >
                  新增
                </button>
                <button
                  onClick={() => {
                    setPage(1);
                    setProducts([]);
                    fetchProducts(1, search, false);
                  }}
                  className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded transition-colors whitespace-nowrap flex-shrink-0"
                >
                  <RefreshCw className="w-5 h-5 flex-shrink-0" />
                </button>
              </div>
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
              <div className="mt-2 grid grid-cols-2 gap-2">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="all">全部品类</option>
                  <option value="main">主营/板卷</option>
                  <option value="pipe">管材</option>
                  <option value="profile">型钢</option>
                  <option value="project">项目</option>
                  <option value="other">其他</option>
                </select>
                <select
                  value={dataFilter}
                  onChange={(e) => setDataFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="all">全部状态</option>
                  <option value="missingImage">缺主图</option>
                  <option value="missingSpec">缺规格</option>
                  <option value="missingDescription">缺描述</option>
                </select>
              </div>
            </div>
          </div>

          {/* 移动端列表 */}
          <div className="flex-1 overflow-y-auto p-4">
            {loading && safeProducts.length === 0 ? (
              <div className="flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 text-sm text-gray-500">
                <RefreshCw className="mb-3 h-5 w-5 animate-spin text-gray-400" />
                正在加载产品列表
              </div>
            ) : safeProducts.length === 0 ? (
              <div className="flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 text-center">
                <p className="text-sm font-semibold text-gray-700">暂无匹配产品</p>
                <p className="mt-1 px-6 text-xs text-gray-500">换个搜索词或筛选条件再试。</p>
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
                      onStats={() => router.push(`/admin/products/stats/${p.id}`)}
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
