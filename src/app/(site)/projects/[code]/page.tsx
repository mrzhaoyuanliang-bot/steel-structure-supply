// src/app/(site)/projects/[code]/page.tsx
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import ProjectDetailClient from "./ProjectDetailClient";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  return {
    title: `${p.title} | 项目与加工定制`,
    description: p.summary || `${p.title}：按需给方案、给交期、给报价。`,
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
