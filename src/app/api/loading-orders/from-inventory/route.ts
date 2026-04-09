// src/app/api/loading-orders/from-inventory/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { createLoadingOrderFromInventoryIds } from "@/lib/loading-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CreateLoadingOrderFromInventoryPayload = {
  inventoryIds?: number[];
};

function normalizeInventoryIds(value: unknown) {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .map((item) => Number(item))
        .filter((item) => Number.isInteger(item) && item > 0)
    )
  );
}

async function assertHoldOrderPermission(userId: number) {
  const allowed = await userHasFeaturePermission(userId, "favorites.hold_order");
  if (!allowed) {
    return NextResponse.json({ ok: false, msg: "当前账号未开通留货清单" }, { status: 403 });
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const body = (await req.json().catch(() => null)) as CreateLoadingOrderFromInventoryPayload | null;
    const inventoryIds = normalizeInventoryIds(body?.inventoryIds);
    if (inventoryIds.length === 0) {
      return NextResponse.json({ ok: false, msg: "请先选择库存" }, { status: 400 });
    }

    const order = await createLoadingOrderFromInventoryIds(user.id, inventoryIds);
    return NextResponse.json({ ok: true, order });
  } catch (error) {
    const message = error instanceof Error ? error.message : "创建装车单失败";
    console.error("按库存创建装车单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
