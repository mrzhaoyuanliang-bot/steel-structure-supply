// src/app/api/delivery-orders/[id]/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import {
  deleteDeliveryOrder,
  getDeliveryOrderDetailById,
  updateDeliveryOrder,
} from "@/lib/delivery-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import type { DeliveryOrderUpdatePayload } from "@/types/delivery-order";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseDeliveryOrderId(value: string) {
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

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const params = await context.params;
    const deliveryOrderId = parseDeliveryOrderId(params.id);
    if (!deliveryOrderId) {
      return NextResponse.json({ ok: false, msg: "发货单ID无效" }, { status: 400 });
    }

    const order = await getDeliveryOrderDetailById(user.id, deliveryOrderId);
    if (!order) {
      return NextResponse.json({ ok: false, msg: "发货单不存在" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, order });
  } catch (error) {
    console.error("获取发货单详情失败:", error);
    return NextResponse.json({ ok: false, msg: "获取发货单详情失败" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const params = await context.params;
    const deliveryOrderId = parseDeliveryOrderId(params.id);
    if (!deliveryOrderId) {
      return NextResponse.json({ ok: false, msg: "发货单ID无效" }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as DeliveryOrderUpdatePayload | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, msg: "请求参数无效" }, { status: 400 });
    }

    const order = await updateDeliveryOrder(user.id, deliveryOrderId, body);
    return NextResponse.json({ ok: true, msg: "发货单更新成功", order });
  } catch (error) {
    const message = error instanceof Error ? error.message : "更新发货单失败";
    console.error("更新发货单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const params = await context.params;
    const deliveryOrderId = parseDeliveryOrderId(params.id);
    if (!deliveryOrderId) {
      return NextResponse.json({ ok: false, msg: "发货单ID无效" }, { status: 400 });
    }

    const result = await deleteDeliveryOrder(user.id, deliveryOrderId);
    return NextResponse.json({ ok: true, msg: "发货单已删除", data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "删除发货单失败";
    console.error("删除发货单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}

