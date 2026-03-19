import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { getUserFeaturePermissionMap } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const { permissions } = await getUserFeaturePermissionMap(user.id);

    return NextResponse.json(
      {
        ok: true,
        userId: user.id,
        phone: user.phone || null,
        permissions,
      },
      {
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (error) {
    console.error("获取当前用户功能权限失败:", error);
    return NextResponse.json({ ok: false, msg: "获取当前用户功能权限失败" }, { status: 500 });
  }
}
