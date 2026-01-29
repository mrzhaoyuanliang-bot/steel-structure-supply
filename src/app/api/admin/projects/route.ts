// src/app/api/admin/projects/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function pickStr(v: unknown, fallback = "") {
  const s = (v ? String(v) : "").toString().trim() as any;
  return s || fallback;
}
function pickInt(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

export async function GET() {
  const rows = await prisma.project.findMany({
    select: {
      id: true,
      code: true,
      title: true,
      summary: true,
      heroImage: true,
      heroImageThumb: true,
      galleryJson: true,
      galleryThumbJson: true,
      contentMd: true,
      sort: true,
      isPublished: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: [{ sort: "asc" }, { updatedAt: "desc" }],
  });
  return NextResponse.json({ ok: true, rows });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));

  const code = pickStr(body.code);
  const title = pickStr(body.title);
  if (!code || !title) {
    return NextResponse.json({ ok: false, error: "code/title 必填" }, { status: 400 });
  }

  // 构建创建数据对象
  const createData = {
    code,
    title,
    summary: pickStr(body.summary) || null,
    heroImage: pickStr(body.heroImage) || null,
    heroImageThumb: pickStr(body.heroImageThumb) || null,
    contentMd: pickStr(body.contentMd) || null,
    sort: pickInt(body.sort, 100),
    isPublished: !!body.isPublished,
    ...(Array.isArray(body.galleryJson) ? { galleryJson: body.galleryJson } : {}),
    ...(Array.isArray(body.galleryThumbJson) ? { galleryThumbJson: body.galleryThumbJson } : {}),
  };

  const row = await prisma.project.create({
    data: createData,
  });

  return NextResponse.json({ ok: true, row });
}
