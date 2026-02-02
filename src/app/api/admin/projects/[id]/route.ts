// src/app/api/admin/projects/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deleteFileFromOSS } from "@/utils/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ParamsLike = { id?: string } | Promise<{ id?: string }>;

async function readId(params: ParamsLike) {
  const p = await Promise.resolve(params);
  const raw = Array.isArray((p as any).id) ? p.id[0] : (p as any).id;
  const id = Number(String(raw || "").trim()) as any;
  if (!Number.isFinite(id) || id <= 0) return null;
  return id;
}

function toArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v || "").trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    const raw = value.trim();
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v || "").trim()).filter(Boolean);
      }
    } catch {
      // fallthrough
    }
    return raw
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
}

function toThumbPairs(value: unknown): Array<{ original: string; thumbnail: string }> {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) => ({
      original: String((v as any)?.original || "").trim(),
      thumbnail: String((v as any)?.thumbnail || "").trim(),
    }))
    .filter((v) => v.original || v.thumbnail);
}

export async function GET(_req: NextRequest, ctx: { params: ParamsLike }) {
  const id = await readId(ctx.params);
  if (!id) return NextResponse.json({ ok: false, error: "bad id" }, { status: 400 });

  const row = await prisma.project.findUnique({ where: { id } });
  if (!row) return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });

  return NextResponse.json({ ok: true, row });
}

export async function PUT(req: NextRequest, ctx: { params: ParamsLike }) {
  const id = await readId(ctx.params);
  if (!id) return NextResponse.json({ ok: false, error: "bad id" }, { status: 400 });

  const oldRow = await prisma.project.findUnique({ where: { id } });
  if (!oldRow) return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });

  const body = await req.json().catch(() => ({}));

  // ✅ 只接收允许更新的字段（避免被乱写）
  const data: Record<string, unknown> = {
    code: String((body as any).code || "").trim(),
    title: String((body as any).title || "").trim(),
    summary: (body as any).summary ? String(body.summary) : null,
    heroImage: (body as any).heroImage ? String(body.heroImage) : null,
    heroImageThumb: (body as any).heroImageThumb ? String(body.heroImageThumb) : null,
    contentMd: (body as any).contentMd ? String(body.contentMd) : null,
    sort: Number((body as any).sort) || 100,
    isPublished: Boolean((body as any).isPublished),
    ...((body as any).galleryJson !== undefined ? { galleryJson: body.galleryJson } : {}),
    ...((body as any).galleryThumbJson !== undefined
      ? { galleryThumbJson: body.galleryThumbJson }
      : {}),
  };

  if (!data.code || !data.title) {
    return NextResponse.json({ ok: false, error: "code/title required" }, { status: 400 });
  }

  const row = await prisma.project.update({ where: { id }, data });

  // 删除已移除的图片（保存后生效）
  try {
    const oldGallery = toArray((oldRow as any).galleryJson);
    const newGallery = toArray((body as any).galleryJson);

    const oldThumbPairs = toThumbPairs((oldRow as any).galleryThumbJson);
    const newThumbPairs = toThumbPairs((body as any).galleryThumbJson);

    const removedGallery = oldGallery.filter((u) => !newGallery.includes(u));
    const removedThumbs = oldThumbPairs.filter(
      (p) =>
        removedGallery.includes(p.original) ||
        !newThumbPairs.some((n) => n.original === p.original)
    );

    const imagesToDelete = new Set<string>();

    const oldHero = String((oldRow as any).heroImage || "").trim();
    const newHero = String((body as any).heroImage || "").trim();
    if (oldHero && oldHero !== newHero) imagesToDelete.add(oldHero);

    const oldHeroThumb = String((oldRow as any).heroImageThumb || "").trim();
    const newHeroThumb = String((body as any).heroImageThumb || "").trim();
    if (oldHeroThumb && oldHeroThumb !== newHeroThumb) imagesToDelete.add(oldHeroThumb);

    removedGallery.forEach((u) => imagesToDelete.add(u));
    removedThumbs.forEach((p) => p.thumbnail && imagesToDelete.add(p.thumbnail));

    for (const p of imagesToDelete) {
      await deleteFileFromOSS(p);
    }
  } catch (err) {
    console.warn("⚠️ 项目图片清理失败:", err);
  }

  return NextResponse.json({ ok: true, row });
}

export async function DELETE(_req: NextRequest, ctx: { params: ParamsLike }) {
  const id = await readId(ctx.params);
  if (!id) return NextResponse.json({ ok: false, error: "bad id" }, { status: 400 });

  const row = await prisma.project.findUnique({ where: { id } });
  if (!row) return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });

  await prisma.project.delete({ where: { id } });

  try {
    const imagesToDelete = new Set<string>();
    if ((row as any).heroImage) imagesToDelete.add(String((row as any).heroImage));
    if ((row as any).heroImageThumb) imagesToDelete.add(String((row as any).heroImageThumb));
    toArray((row as any).galleryJson).forEach((u) => imagesToDelete.add(u));
    toThumbPairs((row as any).galleryThumbJson).forEach((p) => {
      if (p.original) imagesToDelete.add(p.original);
      if (p.thumbnail) imagesToDelete.add(p.thumbnail);
    });

    for (const p of imagesToDelete) {
      await deleteFileFromOSS(p);
    }
  } catch (err) {
    console.warn("⚠️ 项目图片清理失败:", err);
  }
  return NextResponse.json({ ok: true });
}
