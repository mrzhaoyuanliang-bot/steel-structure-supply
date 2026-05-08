// src/app/(site)/products/page.tsx
import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { buildProductFamilyCards } from "@/lib/products/productFamilyCards";
import ProductsClient from "./ProductsClient";

// 强制页面为动态渲染，确保报价和关键词实时
export const dynamic = "force-dynamic";

function getSiteBaseUrl() {
  const raw = process.env.NEXT_PUBLIC_BASE_URL || "https://www.gangxintong.com";
  try {
    return new URL(raw);
  } catch {
    return new URL("https://www.gangxintong.com");
  }
}

/* ============================================================
🚀 核心 SEO 优化：generateMetadata (完整保留您的扩充词库)
============================================================ */
export async function generateMetadata(): Promise<Metadata> {
  const companyName = "天津市钢信通商贸有限公司";

  // 核心地域：覆盖华北主要钢材市场
  const geo = ["天津", "静海", "大邱庄", "河北", "唐山", "沧州", "胜芳", "霸州"];

  // 精准品类：涵盖目前主营的所有产品
  const categories = ["带钢", "热镀锌带钢", "方管", "镀锌方管", "矩形管", "型钢", "角钢", "槽钢"];

  // 商业意图词：抓取有直接采购意向的客户
  const intents = ["今日价格", "最新报价", "厂家", "现货规格表", "含税价", "今日行情"];

  const autoKeywords: string[] = [];
  geo.forEach((g) => {
    categories.forEach((c) => {
      intents.slice(0, 3).forEach((i) => {
        autoKeywords.push(`${g}${c}${i}`);
      });
    });
  });

  const baseUrl = getSiteBaseUrl();

  const title = `钢材产品中心_带钢/管材/型钢现货报价列表 - ${companyName}`;
  const description =
    "钢信通为您提供最新的带钢、方管、镀锌管及各类型钢现货规格表与实时行情。支持厂家直发，提供含税/不含税报价，规格齐全。";

  return {
    metadataBase: baseUrl,
    title,
    description,
    keywords: `钢材型号,${companyName},钢材报价,${autoKeywords.slice(0, 60).join(",")}`,
    alternates: { canonical: "/products" },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      url: `${baseUrl.toString().replace(/\/$/, "")}/products`,
      title,
      description,
      siteName: "Steel Xintong",
    },
  };
}

/* ============================================================
🏙️ 页面组件：ProductsPage
============================================================ */
export default async function ProductsPage() {
  // 1. 服务端获取初始产品数据（生产环境避免缓存导致发布后图片不更新）
  const productsRaw = await prisma.product.findMany({
    orderBy: { id: "desc" },
    select: {
      id: true,
      name: true,
      spec: true,
      category: true,
      productType: true,
      slug: true,
      main_image: true,
      main_image_thumb: true,
      price: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  // ✅ 2. 已切换到本地 /uploads 方案：不再做 OSS 签名
  // 只做序列化，避免 Client Component 报错
  const products = productsRaw.map((p) => ({
    ...p,
    createdAt: p.createdAt?.toISOString?.() || String(p.createdAt || ""),
    updatedAt: p.updatedAt?.toISOString?.() || String(p.updatedAt || ""),
  }));
  const productFamilies = await buildProductFamilyCards(prisma, products, {
    includeQuoteSummaries: false,
  });

  // ✅ 3. 结构化数据注入：提升搜索结果权重
  const baseUrl = getSiteBaseUrl().toString().replace(/\/$/, "");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: productFamilies
      .slice(0, 20)
      .filter((p) => p != null && p.id != null)
      .map((p, index: number) => {
        const href = p?.slug ? `/products/${p.slug}` : `/products/p-${p.id}`;
        return {
          "@type": "ListItem",
          position: index + 1,
          url: `${baseUrl}${href}`,
          name: p.name || "",
          image: p.main_image || undefined,
        };
      }),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <ProductsClient initialProducts={productFamilies} />
    </>
  );
}
