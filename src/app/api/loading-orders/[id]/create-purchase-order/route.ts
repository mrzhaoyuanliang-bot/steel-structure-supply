// src/app/api/loading-orders/[id]/create-purchase-order/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { createPurchaseOrderFromLoadingOrder } from "@/lib/purchase-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseId(value: string) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function POST(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }
    const allowed = await userHasFeaturePermission(user.id, "favorites.hold_order");
    if (!allowed) {
      return NextResponse.json({ ok: false, msg: "当前账号未开通库存链路" }, { status: 403 });
    }

    const { id: rawId } = await context.params;
    const loadingOrderId = parseId(rawId);
    if (!loadingOrderId) {
      return NextResponse.json({ ok: false, msg: "装车单 ID 无效" }, { status: 400 });
    }

    const body = (await _req.json().catch(() => null)) as { itemIds?: number[] } | null;
    const order = await createPurchaseOrderFromLoadingOrder(user.id, loadingOrderId, {
      itemIds: Array.isArray(body?.itemIds) ? body?.itemIds : [],
    });
    return NextResponse.json({ ok: true, order });
  } catch (error) {
    const message = error instanceof Error ? error.message : "生成进货单失败";
    console.error("生成进货单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
