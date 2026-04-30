// src/app/(site)/projects/[code]/page.tsx
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import ProjectDetailClient from "./ProjectDetailClient";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getSiteBaseUrl() {
  const raw = process.env.NEXT_PUBLIC_BASE_URL || "https://gangxintong.com";
  try {
    return new URL(raw.replace(/\/+$/, ""));
  } catch {
    return new URL("https://gangxintong.com");
  }
}

export async function generateMetadata(ctx: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await ctx.params;
  const decodedCode = decodeURIComponent(code || "");
  const p = await prisma.project.findUnique({
    where: { code: decodedCode },
    select: {
      id: true,
      code: true,
      title: true,
      summary: true,
      heroImage: true,
      heroImageThumb: true,
      contentMd: true,
      galleryJson: true,
      galleryThumbJson: true,
      isPublished: true,
    },
  });
  if (!p) return { title: "项目不存在" };

  const baseUrl = getSiteBaseUrl();
  const canonicalPath = `/projects/${encodeURIComponent(p.code)}`;
  const description = p.summary || `${p.title}：按需给方案、给交期、给报价。`;

  return {
    metadataBase: baseUrl,
    title: `${p.title} | 项目与加工定制`,
    description,
    alternates: { canonical: canonicalPath },
    robots: { index: true, follow: true },
    openGraph: {
      type: "article",
      url: new URL(canonicalPath, baseUrl).toString(),
      title: `${p.title} | 项目与加工定制`,
      description,
      images: p.heroImageThumb || p.heroImage ? [p.heroImageThumb || p.heroImage || ""] : undefined,
      siteName: "钢信通",
    },
  };
}

export default async function ProjectDetailPage(ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const decodedCode = decodeURIComponent(code || "");
  const p = await prisma.project.findUnique({
    where: { code: decodedCode },
    select: {
      id: true,
      code: true,
      title: true,
      summary: true,
      heroImage: true,
      heroImageThumb: true,
      contentMd: true,
      galleryJson: true,
      galleryThumbJson: true,
      isPublished: true,
    },
  });
  if (!p || !p.isPublished) return notFound();

  return (
    <ProjectDetailClient
      project={{
        id: p.id,
        title: p.title,
        summary: p.summary || undefined,
        heroImage: p.heroImageThumb || p.heroImage || undefined,
        contentMd: p.contentMd || undefined,
        galleryJson: Array.isArray(p.galleryJson) ? (p.galleryJson as string[]) : [],
        galleryThumbJson: Array.isArray(p.galleryThumbJson)
          ? (p.galleryThumbJson as Array<{ original: string; thumbnail: string }>)
          : [],
      }}
    />
  );
}
