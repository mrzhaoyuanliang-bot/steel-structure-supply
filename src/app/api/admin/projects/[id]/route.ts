// src/app/api/admin/projects/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deleteFileFromOSS } from "@/utils/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ParamsLike = { id?: string } | Promise<{ id?: string }>;

async function readId(params: ParamsLike) {
  const p = await Promise.resolve(params);
  const rawId = Array.isArray(p?.id) ? p.id[0] : p?.id;
  const id = Number(String(rawId || "").trim());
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
    .map((v) => {
      const obj = typeof v === "object" && v !== null ? (v as Record<string, unknown>) : null;
      return {
        original: String(obj?.original || "").trim(),
        thumbnail: String(obj?.thumbnail || "").trim(),
      };
    })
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

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  // ✅ 只接收允许更新的字段（避免被乱写）
  const data: Record<string, unknown> = {
    code: getString(body, "code"),
    title: getString(body, "title"),
    summary: getNullableString(body, "summary"),
    heroImage: getNullableString(body, "heroImage"),
    heroImageThumb: getNullableString(body, "heroImageThumb"),
    contentMd: getNullableString(body, "contentMd"),
    sort: getNumber(body, "sort", 100),
    isPublished: getBoolean(body, "isPublished"),
    ...(body.galleryJson !== undefined ? { galleryJson: body.galleryJson } : {}),
    ...(body.galleryThumbJson !== undefined ? { galleryThumbJson: body.galleryThumbJson } : {}),
  };

  if (!data.code || !data.title) {
    return NextResponse.json({ ok: false, error: "code/title required" }, { status: 400 });
  }

  const row = await prisma.project.update({ where: { id }, data });

  // 删除已移除的图片（保存后生效）
  try {
    const oldGallery = toArray(oldRow.galleryJson);
    const newGallery = toArray(body.galleryJson);

    const oldThumbPairs = toThumbPairs(oldRow.galleryThumbJson);
    const newThumbPairs = toThumbPairs(body.galleryThumbJson);

    const removedGallery = oldGallery.filter((u) => !newGallery.includes(u));
    const removedThumbs = oldThumbPairs.filter(
      (p) =>
        removedGallery.includes(p.original) ||
        !newThumbPairs.some((n) => n.original === p.original)
    );

    const imagesToDelete = new Set<string>();

    const oldHero = String(oldRow.heroImage || "").trim();
    const newHero = getString(body, "heroImage");
    if (oldHero && oldHero !== newHero) imagesToDelete.add(oldHero);

    const oldHeroThumb = String(oldRow.heroImageThumb || "").trim();
    const newHeroThumb = getString(body, "heroImageThumb");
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
    if (row.heroImage) imagesToDelete.add(String(row.heroImage));
    if (row.heroImageThumb) imagesToDelete.add(String(row.heroImageThumb));
    toArray(row.galleryJson).forEach((u) => imagesToDelete.add(u));
    toThumbPairs(row.galleryThumbJson).forEach((p) => {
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

function getString(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  return String(value || "").trim();
}

function getNullableString(body: Record<string, unknown>, key: string): string | null {
  const value = body[key];
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s ? s : null;
}

function getNumber(body: Record<string, unknown>, key: string, fallback: number): number {
  const value = body[key];
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function getBoolean(body: Record<string, unknown>, key: string): boolean {
  return Boolean(body[key]);
}
