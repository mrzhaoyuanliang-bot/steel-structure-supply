// 引入 Next.js 依赖
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

type AdminPayload = {
  role?: string;
  exp?: number;
  iat?: number;
};

function base64UrlDecode(input: string) {
  const pad = "=".repeat((4 - (input.length % 4)) % 4);
  const base64 = (input || "").replace(/-/g, "+").replace(/_/g, "/") + pad;
  return atob(base64);
}

function base64UrlEncode(bytes: Uint8Array) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function verifyAdminTokenEdge(token: string, secret: string): Promise<AdminPayload | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    if (!headerB64 || !payloadB64 || !sigB64) return null;

    const data = `${headerB64}.${payloadB64}`;
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
    const expected = base64UrlEncode(new Uint8Array(signature));
    if (expected !== sigB64) return null;

    const payloadJson = base64UrlDecode(payloadB64);
    const payload = JSON.parse(payloadJson) as AdminPayload;
    if (payload?.exp && Date.now() / 1000 > payload.exp) return null;
    return payload || null;
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 0) cron secret 放行（仅限特定接口）
  if (pathname === "/api/admin/sales-director/summary") {
    const expect = process.env.CRON_SECRET || "";
    const got = request.headers.get("x-cron-secret") || "";
    if (expect && got === expect) {
      return NextResponse.next();
    }
  }

  // 1. 放行登录页面与登录/退出接口，避免循环重定向
  if (
    pathname === "/admin/login" ||
    pathname === "/api/admin/auth/login" ||
    pathname === "/api/admin/auth/logout" ||
    pathname === "/api/admin/import/dqzsteel" ||
    pathname === "/api/admin/import/dqzsteel/sources"
  ) {
    return NextResponse.next();
  }

  // 2. 拦截 /admin 与 /api/admin，校验 token
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    const adminToken = request.cookies.get("gxt_admin")?.value || "";
    const secret = process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET || "";
    const payload =
      adminToken && secret ? await verifyAdminTokenEdge(adminToken, secret) : null;
    if (!payload || payload.role !== "admin") {
      if (pathname.startsWith("/api/admin")) {
        return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
      }
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }
    return NextResponse.next();
  }

  // 3. 其他路由默认放行
  return NextResponse.next();
}

// 定义哪些路径需要经过此中间件检查
export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};
