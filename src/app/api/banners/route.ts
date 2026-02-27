// src/app/api/banners/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await prisma.banner.findMany({
      orderBy: [{ order: "asc" }, { id: "desc" }],
      select: {
        id: true,
        title: true,
        image_url: true,
        link_url: true,
        order: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ ok: true, data: rows || [] });
  } catch (e: unknown) {
    console.error("banners api error:", e);
    const error = e instanceof Error ? e : new Error("banners api error");
    return NextResponse.json(
      { ok: false, error: error.message || "banners api error" },
      { status: 500 }
    );
  }
}
