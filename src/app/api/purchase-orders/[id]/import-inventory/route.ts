// src/app/api/purchase-orders/[id]/import-inventory/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { importInventoriesToPurchaseOrder } from "@/lib/purchase-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseId(value: string) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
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
    const purchaseOrderId = parseId(rawId);
    if (!purchaseOrderId) {
      return NextResponse.json({ ok: false, msg: "进货单 ID 无效" }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as { inventoryIds?: number[] } | null;
    const inventoryIds = Array.isArray(body?.inventoryIds) ? body?.inventoryIds || [] : [];
    const detail = await importInventoriesToPurchaseOrder(user.id, purchaseOrderId, inventoryIds);
    if (!detail) {
      return NextResponse.json({ ok: false, msg: "进货单不存在" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, order: detail.order, items: detail.items });
  } catch (error) {
    const message = error instanceof Error ? error.message : "导入库存失败";
    console.error("导入库存失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
