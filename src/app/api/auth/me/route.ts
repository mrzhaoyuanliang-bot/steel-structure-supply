// src/app/api/auth/me/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import { verifyToken } from "@/lib/auth/jwt";
import { cookies } from "next/headers";

const prisma = new PrismaClient();
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

export async function GET() {
  try {
    // ✅ 你这个项目里 cookies() 返回 Promise，所以必须 await
    const cookieStore = await cookies();
    const token = cookieStore.get("token")?.value || null;

    if (!token) {
      return NextResponse.json({ ok: false, loggedIn: false, user: null }, { status: 401 });
    }

    // ✅ 你要的写法：payload.id
    const payload = verifyToken(token) as unknown;
    const payloadRecord = asRecord(payload);
    const rawId = payloadRecord?.id;
    const userId = typeof rawId === "number" ? rawId : Number(rawId);
    if (!Number.isFinite(userId) || userId <= 0) {
      return NextResponse.json({ ok: false, loggedIn: false, user: null }, { status: 401 });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      return NextResponse.json({ ok: false, loggedIn: false, user: null }, { status: 401 });
    }

    return NextResponse.json(
      { ok: true, loggedIn: true, user },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (e) {
    console.error("❌ auth/me error:", e);
    return NextResponse.json({ ok: false, loggedIn: false, user: null }, { status: 500 });
  }
}
