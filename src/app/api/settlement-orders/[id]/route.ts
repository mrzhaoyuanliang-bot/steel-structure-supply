// src/app/api/settlement-orders/[id]/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import {
  acceptSettlementShortfall,
  applyContractAdvanceToSettlement,
  deleteSettlementOrder,
  getSettlementOrderDetailById,
  reverseSettlementOrder,
  revokeSettlementShortfall,
  syncSettlementItemsFromDelivery,
  updateSettlementOrder,
} from "@/lib/settlement-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import type { UpdateSettlementOrderPayload } from "@/types/settlement-order";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function assertHoldOrderPermission(userId: number) {
  const allowed = await userHasFeaturePermission(userId, "favorites.hold_order");
  if (!allowed) {
    return NextResponse.json({ ok: false, msg: "当前账号未开通留货清单" }, { status: 403 });
  }
  return null;
}

function parseSettlementOrderId(value: string) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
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
    const settlementOrderId = parseSettlementOrderId(params.id);
    if (!settlementOrderId) {
      return NextResponse.json({ ok: false, msg: "结算单ID无效" }, { status: 400 });
    }

    const order = await getSettlementOrderDetailById(user.id, settlementOrderId);
    if (!order) {
      return NextResponse.json({ ok: false, msg: "结算单不存在" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, order });
  } catch (error) {
    console.error("获取结算单详情失败:", error);
    return NextResponse.json({ ok: false, msg: "获取结算单详情失败" }, { status: 500 });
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
    const settlementOrderId = parseSettlementOrderId(params.id);
    if (!settlementOrderId) {
      return NextResponse.json({ ok: false, msg: "结算单ID无效" }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as UpdateSettlementOrderPayload | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, msg: "请求参数无效" }, { status: 400 });
    }

    const order = await updateSettlementOrder(user.id, settlementOrderId, body);
    return NextResponse.json({ ok: true, msg: "结算单更新成功", order });
  } catch (error) {
    const message = error instanceof Error ? error.message : "更新结算单失败";
    console.error("更新结算单失败:", error);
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
    const settlementOrderId = parseSettlementOrderId(params.id);
    if (!settlementOrderId) {
      return NextResponse.json({ ok: false, msg: "结算单ID无效" }, { status: 400 });
    }

    const result = await deleteSettlementOrder(user.id, settlementOrderId);
    return NextResponse.json({ ok: true, msg: "结算单已删除", data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "删除结算单失败";
    console.error("删除结算单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const params = await context.params;
    const settlementOrderId = parseSettlementOrderId(params.id);
    if (!settlementOrderId) {
      return NextResponse.json({ ok: false, msg: "结算单ID无效" }, { status: 400 });
    }

    const action = req.nextUrl.searchParams.get("action");
    if (action === "sync-from-delivery") {
      const order = await syncSettlementItemsFromDelivery(user.id, settlementOrderId);
      return NextResponse.json({ ok: true, msg: "已按发货单同步", order });
    }

    if (action === "accept-shortfall") {
      const body = (await req.json().catch(() => null)) as { remark?: string | null } | null;
      const order = await acceptSettlementShortfall(user.id, settlementOrderId, body?.remark);
      return NextResponse.json({ ok: true, msg: "已接受抹零并完结", order });
    }

    if (action === "revoke-shortfall") {
      const order = await revokeSettlementShortfall(user.id, settlementOrderId);
      return NextResponse.json({ ok: true, msg: "已撤销抹零", order });
    }

    if (action === "apply-contract-advance") {
      const order = await applyContractAdvanceToSettlement(user.id, settlementOrderId);
      return NextResponse.json({ ok: true, msg: "已抵扣合同预收款", order });
    }

    if (action === "reverse-settlement") {
      const result = await reverseSettlementOrder(user.id, settlementOrderId);
      return NextResponse.json({ ok: true, msg: "结算单已反结算", data: result });
    }

    if (!action) {
      return NextResponse.json({ ok: false, msg: "不支持的操作" }, { status: 400 });
    }
    return NextResponse.json({ ok: false, msg: "不支持的操作" }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "同步结算单失败";
    console.error("同步结算单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
