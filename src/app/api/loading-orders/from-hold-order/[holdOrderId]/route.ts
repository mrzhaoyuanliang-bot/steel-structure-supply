// src/app/api/loading-orders/from-hold-order/[holdOrderId]/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { createOrGetLoadingOrderFromHoldOrder } from "@/lib/loading-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseHoldOrderId(value: string) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

async function assertHoldOrderPermission(userId: number) {
  const allowed = await userHasFeaturePermission(userId, "favorites.hold_order");
  if (!allowed) {
    return NextResponse.json({ ok: false, msg: "当前账号未开通留货清单" }, { status: 403 });
  }
  return null;
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ holdOrderId: string }> }
) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const params = await context.params;
    const holdOrderId = parseHoldOrderId(params.holdOrderId);
    if (!holdOrderId) {
      return NextResponse.json({ ok: false, msg: "留货单ID无效" }, { status: 400 });
    }

    const order = await createOrGetLoadingOrderFromHoldOrder(user.id, holdOrderId);
    return NextResponse.json({ ok: true, order });
  } catch (error) {
    const message = error instanceof Error ? error.message : "创建装车单失败";
    console.error("创建装车单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
