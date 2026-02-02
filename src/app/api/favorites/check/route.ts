// src/app/api/favorites/check/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { buildRowKey, splitUnifiedKey } from "@/lib/pricing/unifiedSnapshot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function pickKeyFromUrl(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    return String(searchParams.get("key") || "").trim();
  } catch {
    return "";
  }
}

async function readBodySafe(req: Request) {
  try {
    return await req.json();
  } catch {
    return {};
  }
}

export async function GET(req: Request) {
  try {
    const u = await getUserFromRequest();
    if (!u?.id) return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });

    const key = pickKeyFromUrl(req);
    if (!key) return NextResponse.json({ ok: false, msg: "缺少 key" }, { status: 400 });

    let existed = await prisma.favorite.findFirst({
      where: { userId: String(u.id), key },
      select: { id: true },
    });
    if (!existed) {
      try {
        const meta = splitUnifiedKey(key);
        const baseKey = buildRowKey({
          productType: meta.productType,
          spec: meta.spec,
          thickness: meta.thickness ?? null,
          material: meta.material ?? null,
        });
        if (baseKey && baseKey !== key) {
          existed = await prisma.favorite.findFirst({
            where: { userId: String(u.id), key: baseKey },
            select: { id: true },
          });
        }
      } catch {
        // ignore
      }
    }

    return NextResponse.json({ ok: true, favorited: !!existed });
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, msg: e instanceof Error ? e.message : "favorites check error" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const u = await getUserFromRequest();
    if (!u?.id) return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });

    const body = await readBodySafe(req);
    const key = String((body as { key?: unknown }).key || "").trim() || pickKeyFromUrl(req);
    if (!key) return NextResponse.json({ ok: false, msg: "缺少 key" }, { status: 400 });

    let existed = await prisma.favorite.findFirst({
      where: { userId: String(u.id), key },
      select: { id: true },
    });
    if (!existed) {
      try {
        const meta = splitUnifiedKey(key);
        const baseKey = buildRowKey({
          productType: meta.productType,
          spec: meta.spec,
          thickness: meta.thickness ?? null,
          material: meta.material ?? null,
        });
        if (baseKey && baseKey !== key) {
          existed = await prisma.favorite.findFirst({
            where: { userId: String(u.id), key: baseKey },
            select: { id: true },
          });
        }
      } catch {
        // ignore
      }
    }

    return NextResponse.json({ ok: true, favorited: !!existed });
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, msg: e instanceof Error ? e.message : "favorites check error" },
      { status: 500 }
    );
  }
}
