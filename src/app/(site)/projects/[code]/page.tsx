// src/app/(site)/projects/[code]/page.tsx
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import ProjectDetailClient from "./ProjectDetailClient";
import { getProjectDisplay } from "@/data/projectDisplayData";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getSiteBaseUrl() {
  return new URL("https://mysteelhub.com");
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
  if (!p) return { title: "Project Not Found" };

  const baseUrl = getSiteBaseUrl();
  const canonicalPath = `/projects/${encodeURIComponent(p.code)}`;
  const display = getProjectDisplay(p.code);
  const displayTitle = display?.title ?? p.title;
  const description = display?.summary ?? p.summary ?? `${displayTitle} — custom steel fabrication with tailored specs, lead times, and pricing.`;

  return {
    metadataBase: baseUrl,
      title: `${displayTitle} | Projects & Fabrication`,
      description,
      alternates: { canonical: canonicalPath },
      robots: { index: true, follow: true },
      openGraph: {
        type: "article",
        url: new URL(canonicalPath, baseUrl).toString(),
        title: `${displayTitle} | Projects & Fabrication`,
        description,
        images: p.heroImageThumb || p.heroImage ? [p.heroImageThumb || p.heroImage || ""] : undefined,
        siteName: "GXT Steel Hub",
      },
      twitter: {
        card: "summary_large_image",
        title: `${displayTitle} | Projects & Fabrication`,
        description,
        images: p.heroImageThumb || p.heroImage ? [p.heroImageThumb || p.heroImage || ""] : undefined,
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
      code={p.code}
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
