// src/app/(site)/products/page.tsx
import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { buildProductFamilyCards } from "@/lib/products/productFamilyCards";
import ProductsClient from "./ProductsClient";

// 强制页面为动态渲染，确保报价和关键词实时
export const dynamic = "force-dynamic";

function getSiteBaseUrl() {
  return new URL("https://mysteelhub.com");
}

export async function generateMetadata(): Promise<Metadata> {
  const companyName = "GXT Steel Hub";

  const categories = [
    "steel sheet", "steel pipe", "square tube", "galvanized pipe",
    "angle steel", "channel steel", "H-beam", "strip steel",
  ];

  const qualifiers = ["supplier", "quote", "specifications", "steel products"];

  const autoKeywords: string[] = [];
  categories.forEach((c) => {
    qualifiers.forEach((q) => {
      autoKeywords.push(`${c} ${q}`);
    });
  });

  const baseUrl = getSiteBaseUrl();

  const title = `Steel Products Center | Steel Sheets, Pipes & Profile Steel - ${companyName}`;
  const description =
    `Browse ${companyName}'s complete range of steel products including steel sheets, pipes, square tubes, galvanized pipes, angle steel, channel steel, H-beams, and strip steel. Request a quote with your specs and quantities for a tailored response.`;

  return {
    metadataBase: baseUrl,
    title,
    description,
    keywords: autoKeywords.slice(0, 60).join(", "),
    alternates: { canonical: "/products" },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      url: `${baseUrl.toString().replace(/\/$/, "")}/products`,
      title,
      description,
      siteName: "GXT Steel Hub",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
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
    price: null,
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
