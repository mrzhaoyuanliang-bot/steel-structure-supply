// src/app/api/purchase-orders/[id]/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import {
  deletePurchaseOrder,
  getPurchaseOrderDetail,
  updatePurchaseOrder,
} from "@/lib/purchase-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import type { PurchaseOrderUpdatePayload } from "@/types/purchase-order";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseId(value: string) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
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

    const detail = await getPurchaseOrderDetail(user.id, purchaseOrderId);
    if (!detail) {
      return NextResponse.json({ ok: false, msg: "进货单不存在" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, order: detail.order, items: detail.items });
  } catch (error) {
    console.error("获取进货单失败:", error);
    return NextResponse.json({ ok: false, msg: "获取进货单失败" }, { status: 500 });
  }
}

async function handleUpdate(req: NextRequest, context: { params: Promise<{ id: string }> }) {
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

    const body = (await req.json().catch(() => null)) as PurchaseOrderUpdatePayload | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, msg: "请求参数无效" }, { status: 400 });
    }

    const detail = await updatePurchaseOrder(user.id, purchaseOrderId, body);
    if (!detail) {
      return NextResponse.json({ ok: false, msg: "进货单不存在" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, order: detail.order, items: detail.items });
  } catch (error) {
    const message = error instanceof Error ? error.message : "更新进货单失败";
    console.error("更新进货单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}

export async function PUT(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  return handleUpdate(req, context);
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  return handleUpdate(req, context);
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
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

    await deletePurchaseOrder(user.id, purchaseOrderId);
    return NextResponse.json({ ok: true, msg: "进货单已删除" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "删除进货单失败";
    console.error("删除进货单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
