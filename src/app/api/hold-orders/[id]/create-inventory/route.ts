// src/app/api/hold-orders/[id]/create-inventory/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { getHoldOrderDetailById } from "@/lib/hold-orders";
import { createInventoryFromHoldOrder } from "@/lib/inventory";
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
    const holdOrderId = parseId(rawId);
    if (!holdOrderId) {
      return NextResponse.json({ ok: false, msg: "留货单 ID 无效" }, { status: 400 });
    }

    const holdOrder = await getHoldOrderDetailById(user.id, holdOrderId);
    if (!holdOrder) {
      return NextResponse.json({ ok: false, msg: "留货单不存在" }, { status: 404 });
    }
    if (holdOrder.status === "VOID") {
      return NextResponse.json({ ok: false, msg: "已作废的留货单不能建立库存" }, { status: 400 });
    }

    const result = await createInventoryFromHoldOrder(user.id, holdOrderId);
    const inventoryIds = Array.isArray((result as { inventoryIds?: number[] }).inventoryIds)
      ? (result as { inventoryIds?: number[] }).inventoryIds || []
      : result.inventory?.id
        ? [result.inventory.id]
        : [];

    return NextResponse.json({ ok: true, ...result, inventoryIds, purchaseOrderIds: [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "建立库存失败";
    console.error("建立库存失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
