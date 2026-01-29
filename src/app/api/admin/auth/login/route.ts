//src/app/api/admin/auth/login/route.ts
import { NextResponse } from "next/server";
import * as bcrypt from "bcryptjs";
import { signAdminToken } from "@/lib/auth/adminAuth";

// ⚠️ 注意：如果您的代码中没有使用 JWT 令牌，下面的 Cookie 逻辑是正确的。
// 如果您想使用 JWT 令牌，需要引入您的 signToken 函数并替换 cookieValue。

export async function POST(req: Request) {
  const { password } = await req.json();

  // 1. 读取加密后的哈希值
  const adminPassHash = process.env.ADMIN_PASS_HASH;

  if (!adminPassHash) {
    return NextResponse.json(
      { ok: false, msg: "未设置后台密码（ADMIN_PASS_HASH）" },
      { status: 500 }
    );
  }

  // 2. 使用 bcrypt 进行安全哈希比对
  const isMatch = bcrypt.compareSync(password, adminPassHash);

  if (!isMatch) {
    // 密码比对失败
    return NextResponse.json({ ok: false, msg: "密码错误" }, { status: 401 });
  }

  // -------------------------------------------------------------------
  // ✅ 核心修正：通过 Response Header 手动设置 Cookie
  // -------------------------------------------------------------------

  const cookieName = "gxt_admin";
  const cookieValue = signAdminToken({ role: "admin", issuedAt: Date.now() });
  // 设置 Cookie 有效期为 12 小时（秒）
  const maxAge = 60 * 60 * 12;

  // 构造 Set-Cookie 标头字符串
  // 仅在 https 场景下设置 Secure，避免 http 环境下 Cookie 被浏览器丢弃
  const proto =
    req.headers.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "");
  const isHttps = proto === "https";
  const secure = isHttps ? " Secure;" : "";
  const setCookieHeader = `${cookieName}=${cookieValue}; Max-Age=${maxAge}; Path=/; HttpOnly; SameSite=Lax;${secure}`;

  // 3. 返回成功的响应，并在 Headers 中添加 Set-Cookie
  return NextResponse.json(
    { ok: true, msg: "登录成功" },
    {
      status: 200,
      headers: {
        "Set-Cookie": setCookieHeader,
      },
    }
  );
}
