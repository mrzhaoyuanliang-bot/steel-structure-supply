// src/app/products/[slug]/page.tsx
import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import ProductClientView from "./ProductClientView";
import { signUrlFromOssUrl } from "@/utils/storage";
import { getSpecVariants } from "@/utils/spec-helper";
import { getBestUnifiedQuote } from "@/lib/pricing/snapshotReader";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { resolveProductCode } from "@/lib/productCatalog";
import { getLegacyProductRedirectPath } from "@/lib/seo/productLegacyRedirect";

// 导入客户端组件所需的类型
type ProductProps = {
  id: number;
  name: string;
  slug: string | null;

  productType?: string | null;
  product_type?: string | null;
  productTypeCode?: string | null;
  code?: string | null;

  spec: string | null;
  material: string | null;
  standard: string | null;
  origin: string | null;
  description: string | null;

  main_image: string | null;
  main_image_thumb: string | null;
  gallery: string[];

  price?: number | null;
  unit?: string | null;
  features?: string | null;
  updatedAt?: string;
  // ✅ 执行标准结构化字段（来自 product_standard）
  standardSlug?: string | null;
  standardTitle?: string | null;
  standardCodeRef?: string | null;
};

type Props = {
  params: Promise<{ slug: string }>;
};

// 产品数据类型定义（基于 Prisma 模型）
type ProductData = {
  id: number;
  name: string;
  category: string;
  spec?: string | null;
  price?: number | null;
  price_no_tax?: number | null;
  unit?: string | null;
  description?: string | null;
  material?: string | null;
  standard?: string | null;
  standardCode?: string | null;
  origin?: string | null;
  features?: string | null;
  main_image?: string | null;
  main_image_thumb?: string | null;
  gallery?: unknown;
  createdAt?: Date;
  updatedAt?: Date;
  slug?: string | null;
  productType?: string | null;
  base_price_id?: number | null;
  spec_json?: unknown;
  ai_context?: unknown;
  thickness?: string | null;
};

const SIGN_URL_EXPIRES = 3600 * 24; // 24h

function getSiteBaseUrl() {
  const raw = process.env.NEXT_PUBLIC_BASE_URL || "https://gangxintong.com";
  try {
    return new URL(raw.replace(/\/+$/, ""));
  } catch {
    return new URL("https://gangxintong.com");
  }
}

function shouldSignOssUrl(url?: string | null) {
  if (!url) return false;
  const u = String(url).trim();
  if (!u) return false;
  if (u.startsWith("/images/")) return false;
  if (u.startsWith("/uploads/")) return false;
  return /^https?:\/\//i.test(u);
}

/** ✅ 从产品信息兜底解析 thickness（只用于“更精准命中”） */
function parseThicknessFromProductSpec(
  spec?: string | null,
  productType?: string | null
): string | null {
  const resolvedType = resolveProductCode(productType) || String(productType || "").trim();
  if (resolvedType === "round_steel" || resolvedType === "round_gi_steel") {
    return null;
  }

  const s0 = String(spec || "").trim();
  if (!s0) return null;

  const s = s0.replace(/[×xX]/g, "*").replace(/\s+/g, "");
  const parts = s.split("*").filter(Boolean);
  if (parts.length < 2) return null;

  const last = parts[parts.length - 1];
  const m = last.match(/([0-9]+(?:\.[0-9]+)?)/);
  return m?.[1] ? String(m[1]) : null;
}

/**
 * ✅ B）兼容所有 -+数字（更稳）
 * - "--33" => 33
 * - "+33"  => 33
 * - "-33"  => -33
 * - "+-33" => -33
 * - "-+33" => -33
 */
function parseSignedId(raw: string): number | null {
  const s = String(raw || "").trim();
  if (!s) return null;

  // 只接受：由 + / - 组成的前缀 + 数字
  const m = s.match(/^([+-]*)(\d+)$/);
  if (!m) return null;

  const signs = m[1] || "";
  const digits = m[2] || "";
  if (!digits) return null;

  // '-' 的个数为奇数 => 负数；偶数 => 正数
  const minusCount = (signs.match(/-/g) || []).length;
  const neg = minusCount % 2 === 1;

  const n = Number(digits);
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
}

/** ✅ DB 查询（生产环境避免缓存导致发布后图片不更新） */
const getProductBySlug = async (slug: string) => {
  const key = String(slug || "").trim();
  if (!key) return null;

  // 1) p-33 / product-33
  const m = key.match(/^(?:p-|product-)(.+)$/i);
  if (m?.[1]) {
    const maybeId = parseSignedId(m[1]);
    if (maybeId != null) {
      const product = await prisma.product.findFirst({
        where: { id: maybeId },
        select: {
          id: true,
          name: true,
          category: true,
          spec: true,
          price: true,
          price_no_tax: true,
          unit: true,
          description: true,
          material: true,
          standard: true,
          standardCode: true,
          origin: true,
          features: true,
          main_image: true,
          main_image_thumb: true,
          gallery: true,
          createdAt: true,
          updatedAt: true,
          slug: true,
          productType: true,
          base_price_id: true,
          spec_json: true,
          ai_context: true,
        },
      });
      if (product) return product;
    }
  }

  // 2) 纯 -+数字（含 --33 / +33 / +-33）
  const maybeId = parseSignedId(key);
  if (maybeId != null) {
    const product = await prisma.product.findFirst({
      where: { id: maybeId },
      select: {
        id: true,
        name: true,
        category: true,
        spec: true,
        price: true,
        price_no_tax: true,
        unit: true,
        description: true,
        material: true,
        standard: true,
        standardCode: true,
        origin: true,
        features: true,
        main_image: true,
        main_image_thumb: true,
        gallery: true,
        createdAt: true,
        updatedAt: true,
        slug: true,
        productType: true,
        base_price_id: true,
        spec_json: true,
        ai_context: true,
      },
    });
    if (product) return product;
  }

  // 3) 正常 slug
  const product = await prisma.product.findFirst({
    where: { slug: key },
    select: {
      id: true,
      name: true,
      category: true,
      spec: true,
      price: true,
      price_no_tax: true,
      unit: true,
      description: true,
      material: true,
      standard: true,
      standardCode: true,
      origin: true,
      features: true,
      main_image: true,
      main_image_thumb: true,
      gallery: true,
      createdAt: true,
      updatedAt: true,
      slug: true,
      productType: true,
      base_price_id: true,
      spec_json: true,
      ai_context: true,
    },
  });
  return product;
};

async function getNewSlugFromRedirect(oldSlug: string): Promise<string | null> {
  const key = String(oldSlug || "").trim();
  if (!key) return null;
  const row = await prisma.productslugredirect.findUnique({
    where: { oldSlug: key },
    select: { newSlug: true },
  });
  return row?.newSlug ? String(row.newSlug).trim() : null;
}

/** ✅ 从 product_standard 补齐：slug/title/code（不依赖 Prisma model 命名） */
async function getStandardMetaByCode(code: string | null | undefined) {
  const c = String(code || "").trim();
  if (!c) return { standardSlug: null, standardTitle: null, standardCodeRef: null };

  try {
    const rows = await prisma.$queryRaw<
      Array<{ slug: string | null; title: string | null; code: string | null }>
    >`
      SELECT slug, title, code
      FROM product_standard
      WHERE code = ${c}
      LIMIT 1
    `;

    const r = rows?.[0];
    return {
      standardSlug: r?.slug ?? null,
      standardTitle: r?.title ?? null,
      standardCodeRef: r?.code ?? c ?? null,
    };
  } catch {
    return { standardSlug: null, standardTitle: null, standardCodeRef: c || null };
  }
}

async function signProductUrls(product: ProductData) {
  if (!product) return null;

  const galleryUrls = Array.isArray(product.gallery)
    ? product.gallery.filter((url): url is string => typeof url === "string" && url.length > 0)
    : [];

  const [signedMainImage, signedMainImageThumb, signedGallery] = await Promise.all([
    shouldSignOssUrl(product.main_image || null)
      ? signUrlFromOssUrl(product.main_image!, SIGN_URL_EXPIRES)
      : product.main_image || null,

    shouldSignOssUrl(product.main_image_thumb || null)
      ? signUrlFromOssUrl(product.main_image_thumb!, SIGN_URL_EXPIRES)
      : product.main_image_thumb || null,

    galleryUrls.length > 0
      ? Promise.all(
          galleryUrls.map((url) =>
            shouldSignOssUrl(url) ? signUrlFromOssUrl(url, SIGN_URL_EXPIRES) : url
          )
        )
      : [],
  ]);

  return {
    ...product,
    main_image: signedMainImage,
    main_image_thumb: signedMainImageThumb,
    gallery: signedGallery,
  };
}

function getRawSpecFromJson(specJson: unknown): string {
  if (!specJson || typeof specJson !== "object") return "";
  if (!("raw" in specJson)) return "";
  const raw = (specJson as { raw?: unknown }).raw;
  return typeof raw === "string" ? raw.trim() : "";
}

/* ============================================================
🚀 generateMetadata
============================================================ */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) return { title: "产品未找到" };

  const productName = product.name;
  const companyName = "钢信通";

  const rawSpecFromJson = getRawSpecFromJson(product.spec_json);
  const displaySpec = rawSpecFromJson || product.spec || "";
  const specVariants = getSpecVariants(displaySpec);

  const geos = ["天津", "静海", "大邱庄", "河北", "华北", "唐山", "沧州", "胜芳", "霸州"];
  const intents = [
    "价格",
    "最新报价",
    "今日报价",
    "规格表",
    "厂家直销",
    "现货供应",
    "含税价",
    "今日行情",
    "多少钱一吨",
  ];

  const keywordSet = new Set<string>();
  keywordSet.add(`${productName}厂家`);
  keywordSet.add(`${companyName}${productName}`);

  specVariants.forEach((s) => {
    keywordSet.add(`${s}${productName}`);
    geos.forEach((geo) => {
      intents.forEach((intent) => {
        keywordSet.add(`${geo}${s}${productName}${intent}`);
        keywordSet.add(`${s}${productName}${intent}`);
        keywordSet.add(`${geo}${productName}${intent}`);
      });
    });
  });

  const allKeywords = Array.from(keywordSet).slice(0, 100).join("，");

  let ogImage = product.main_image as string | null;
  if (shouldSignOssUrl(ogImage)) {
    ogImage = await signUrlFromOssUrl(ogImage!, 3600 * 48);
  }

  const baseUrl = getSiteBaseUrl();
  const canonicalPath = `/products/${product.slug || `p-${product.id}`}`;
  const canonicalUrl = new URL(canonicalPath, baseUrl).toString();

  return {
    metadataBase: baseUrl,
    title: `${productName}${displaySpec ? `(${displaySpec})` : ""} - 厂家现货报价 - ${companyName}`,
    description: `为您提供${productName}${displaySpec ? `(规格:${displaySpec})` : ""}的最新${intents
      .slice(0, 5)
      .join("/")}信息。已关联${specVariants.join("及")}查询，厂家直供，现货充足。`,
    keywords: allKeywords,
    alternates: { canonical: canonicalPath },
    robots: { index: true, follow: true },
    openGraph: {
      title: `${productName}_${displaySpec}_价格行情`,
      description: product.description?.slice(0, 100),
      url: canonicalUrl,
      images: ogImage ? [ogImage] : undefined,
    },
  };
}

/* ============================================================
🏙️ ProductPage
============================================================ */
export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const requestedSlug = String(slug || "").trim();

  const product = await getProductBySlug(slug);
  if (!product) {
    const redirectedSlug = await getNewSlugFromRedirect(requestedSlug);
    if (redirectedSlug && redirectedSlug !== requestedSlug) {
      permanentRedirect(`/products/${redirectedSlug}`);
    }
    const legacyRedirectPath = await getLegacyProductRedirectPath(requestedSlug);
    if (legacyRedirectPath) {
      permanentRedirect(legacyRedirectPath);
    }
    notFound();
  }

  // 统一 canonical：若用旧路径（含 p-id / 纯 id）访问，永久跳转到当前 slug
  const canonicalSlug = String(product.slug || "").trim();
  if (canonicalSlug && canonicalSlug !== requestedSlug) {
    permanentRedirect(`/products/${canonicalSlug}`);
  }

  // ✅ 图片处理：仅对 OSS 链接签名
  const productWithSignedUrls = await signProductUrls(product);
  if (!productWithSignedUrls) notFound();

  const rawSpecFromJson = getRawSpecFromJson(productWithSignedUrls.spec_json);
  const displaySpec = rawSpecFromJson || productWithSignedUrls.spec || "";

  // ✅ 登录态：决定是否可以看到不含税
  let canSeeNet = false;
  try {
    const u = await getUserFromRequest();
    canSeeNet = !!u?.id;
  } catch {
    canSeeNet = false;
  }

  // ✅ 执行标准：从 product_standard 补齐 slug/title/code
  const standardCodeFromProduct = productWithSignedUrls.standardCode || null;

  const stdMeta = await getStandardMetaByCode(standardCodeFromProduct);

  /**
   * ✅ 首屏价：只取“最低价”（不带定位）
   */
  let initialSmartPrice: null | {
    key: string | null;
    priceTax: number | null;
    priceNet: number | null;
    warehouseName: string | null;
    factory: string | null;
    material: string | null;
    spec: string | null;
    thickness: string | null;
    updatedAt: string | null;
  } = null;

  const productType = String(productWithSignedUrls.productType || "").trim();
  if (productType) {
    try {
      const spec = (displaySpec || null) as string | null;
      const thickness = parseThicknessFromProductSpec(displaySpec || null, productType);

      const material = (productWithSignedUrls.material || null) as string | null;

      const best = await getBestUnifiedQuote({
        productType,
        spec,
        thickness,
        material,
        userLat: null,
        userLng: null,
        canSeeNet,
      });

      if (best?.ok && best.data) {
        const row = best.data;
        initialSmartPrice = {
          key: row.key ?? null,
          priceTax: row.priceTax ?? null,
          priceNet: row.priceNet ?? null,
          warehouseName: row.warehouseName ?? row.factory ?? null,
          factory: row.factory ?? null,
          material: row.material ?? null,
          spec: row.spec ?? spec ?? null,
          thickness: row.thickness ? String(row.thickness) : (thickness ?? null),
          updatedAt: row.updatedAt ?? null,
        };
      }
    } catch (e) {
      console.error("getBestUnifiedQuote failed:", e);
      initialSmartPrice = null;
    }
  }

  // ✅ 传给客户端前做序列化 + 注入执行标准结构化字段
  const serializedProduct: ProductProps = {
    id: productWithSignedUrls.id,
    name: productWithSignedUrls.name,
    slug: productWithSignedUrls.slug || null,

    productType: productWithSignedUrls.productType || null,
    product_type: productWithSignedUrls.productType || null, // 兼容字段
    productTypeCode: null,
    code: null,

    spec: displaySpec || null,
    material: productWithSignedUrls.material || null,
    standard: productWithSignedUrls.standard || null,
    origin: productWithSignedUrls.origin || null,
    description: productWithSignedUrls.description || null,

    main_image: productWithSignedUrls.main_image || null,
    main_image_thumb: productWithSignedUrls.main_image_thumb || null,
    gallery: Array.isArray(productWithSignedUrls.gallery) ? productWithSignedUrls.gallery : [],

    price: productWithSignedUrls.price || null,
    unit: productWithSignedUrls.unit || null,
    features: productWithSignedUrls.features || null,
    updatedAt: productWithSignedUrls.updatedAt?.toISOString?.() || new Date().toISOString(),

    // ✅ 执行标准（给右侧卡片/跳转用）
    standardSlug: stdMeta.standardSlug,
    standardTitle: stdMeta.standardTitle,
    standardCodeRef: stdMeta.standardCodeRef,
  };

  return <ProductClientView product={serializedProduct} initialSmartPrice={initialSmartPrice} />;
}
