// src/app/api/loading-orders/route.ts

import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { listLoadingOrdersByUser } from "@/lib/loading-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function assertHoldOrderPermission(userId: number) {
  const allowed = await userHasFeaturePermission(userId, "favorites.hold_order");
  if (!allowed) {
    return NextResponse.json({ ok: false, msg: "当前账号未开通留货清单" }, { status: 403 });
  }
  return null;
}

export async function GET() {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const items = await listLoadingOrdersByUser(user.id);
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    console.error("获取装车单列表失败:", error);
    return NextResponse.json({ ok: false, msg: "获取装车单列表失败" }, { status: 500 });
  }
}
