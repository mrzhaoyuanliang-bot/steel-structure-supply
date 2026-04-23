// src/app/api/hold-orders/[id]/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import {
  deleteHoldOrder,
  getHoldOrderDetailById,
  updateHoldOrder,
  voidHoldOrder,
} from "@/lib/hold-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import type { HoldOrderUpdatePayload } from "@/types/hold-order";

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

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const params = await context.params;
    const holdOrderId = parseHoldOrderId(params.id);
    if (!holdOrderId) {
      return NextResponse.json({ ok: false, msg: "留货单ID无效" }, { status: 400 });
    }

    const order = await getHoldOrderDetailById(user.id, holdOrderId);
    if (!order) {
      return NextResponse.json({ ok: false, msg: "留货单不存在" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, order });
  } catch (error) {
    console.error("获取留货单详情失败:", error);
    return NextResponse.json({ ok: false, msg: "获取留货单详情失败" }, { status: 500 });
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
    const holdOrderId = parseHoldOrderId(params.id);
    if (!holdOrderId) {
      return NextResponse.json({ ok: false, msg: "留货单ID无效" }, { status: 400 });
    }

    const action = req.nextUrl.searchParams.get("action");
    if (action === "void") {
      const body = (await req.json().catch(() => null)) as { reason?: string | null } | null;
      const order = await voidHoldOrder(user.id, holdOrderId, body?.reason);
      return NextResponse.json({ ok: true, msg: "留货单已作废", order });
    }

    const body = (await req.json().catch(() => null)) as HoldOrderUpdatePayload | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, msg: "请求参数无效" }, { status: 400 });
    }

    const order = await updateHoldOrder(user.id, holdOrderId, body);
    return NextResponse.json({ ok: true, msg: "留货单更新成功", order });
  } catch (error) {
    const message = error instanceof Error ? error.message : "更新留货单失败";
    console.error("更新留货单失败:", error);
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
    const holdOrderId = parseHoldOrderId(params.id);
    if (!holdOrderId) {
      return NextResponse.json({ ok: false, msg: "留货单ID无效" }, { status: 400 });
    }

    const result = await deleteHoldOrder(user.id, holdOrderId);
    return NextResponse.json({ ok: true, msg: "留货单已删除", data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "删除留货单失败";
    console.error("删除留货单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
