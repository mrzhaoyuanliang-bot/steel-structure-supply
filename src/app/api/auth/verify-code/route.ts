// src/app/api/auth/verify-code/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import { signToken } from "@/lib/auth/jwt";
import { codeStore } from "@/lib/codeStore";

const prisma = new PrismaClient();
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalizePhone(phone: unknown) {
  return String(phone || "").replace(/[^\d]/g, "");
}

function isValidCnPhone(phone: string) {
  return /^1\d{10}$/.test(phone);
}

export async function POST(req: Request) {
  try {
    const { phone: rawPhone, code: rawCode } = await req.json();
    const phone = normalizePhone(rawPhone);
    const code = String(rawCode || "").trim();

    if (!phone || !code) {
      return NextResponse.json({ ok: false, msg: "缺少参数" }, { status: 400 });
    }
    if (!isValidCnPhone(phone)) {
      return NextResponse.json({ ok: false, msg: "手机号格式不正确" }, { status: 400 });
    }

    const verifyResult = codeStore.verify(phone, code);
    if (!verifyResult.ok) {
      return NextResponse.json({ ok: false, msg: verifyResult.msg }, { status: 401 });
    }

    let user = await prisma.user.findUnique({ where: { phone } });
    if (!user) {
      user = await prisma.user.create({ data: { phone, role: "user" } });
    }

    const token = signToken({ id: user.id, phone: user.phone });

    const res = NextResponse.json({ ok: true, user });
    const isProd = process.env.NODE_ENV === "production";

    // ✅ 只写 token（全站登录态唯一来源）
    res.cookies.set({
      name: "token",
      value: String(token),
      httpOnly: true,
      secure: isProd,
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
      path: "/",
    });

    // ❌ 不再写 gxt_user（避免双体系导致循环）
    // res.cookies.set(...)

    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (e) {
    console.error("❌ verify-code error:", e);
    return NextResponse.json({ ok: false, msg: "服务器错误" }, { status: 500 });
  }
}
