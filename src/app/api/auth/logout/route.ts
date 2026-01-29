// src/app/api/auth/logout/route.ts
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clearCookie(res: NextResponse, name: string) {
  const isProd = process.env.NODE_ENV === "production";

  // ✅ 最稳的删 cookie 方式：Max-Age=0 + Expires=过去时间 + Path=/
  res.cookies.set({
    name,
    value: "",
    maxAge: 0,
    expires: new Date(0),
    path: "/",
    httpOnly: true, // token/gxt_user 本来就是 httpOnly（你 verify-code 里设置了）
    sameSite: "lax",
    secure: isProd,
  });
}

export async function POST() {
  const res = NextResponse.json({ ok: true });

  // ✅ 退出：清 token（现在你的登录态以 token 为准）
  clearCookie(res, "token");

  // ✅ 兼容：如果历史遗留还有 gxt_user，也一起清掉（不影响）
  clearCookie(res, "gxt_user");

  // ✅ 防缓存
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.headers.set("Pragma", "no-cache");
  res.headers.set("Expires", "0");

  return res;
}

// 允许 GET 退出（可选）
export async function GET() {
  return POST();
}
