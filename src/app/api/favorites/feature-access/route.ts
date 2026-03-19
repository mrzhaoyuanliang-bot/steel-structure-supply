import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { isSupportedUserFeatureKey } from "@/lib/user-feature-permission-keys";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const body = (await req.json().catch(() => null)) as { featureKey?: unknown } | null;
    const featureKey = String(body?.featureKey || "").trim();

    if (!isSupportedUserFeatureKey(featureKey)) {
      return NextResponse.json({ ok: false, msg: "featureKey 无效" }, { status: 400 });
    }

    const enabled = await userHasFeaturePermission(user.id, featureKey);
    if (!enabled) {
      return NextResponse.json({ ok: false, msg: "当前账号未开通该功能" }, { status: 403 });
    }

    return NextResponse.json({ ok: true, featureKey, enabled: true });
  } catch (error) {
    console.error("收藏功能权限校验失败:", error);
    return NextResponse.json({ ok: false, msg: "收藏功能权限校验失败" }, { status: 500 });
  }
}
