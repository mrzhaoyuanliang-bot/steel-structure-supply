// src/app/api/admin/projects/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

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
  return NextResponse.json({ ok: true, row });
}

export async function DELETE(_req: NextRequest, ctx: { params: ParamsLike }) {
  const id = await readId(ctx.params);
  if (!id) return NextResponse.json({ ok: false, error: "bad id" }, { status: 400 });

  await prisma.project.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
