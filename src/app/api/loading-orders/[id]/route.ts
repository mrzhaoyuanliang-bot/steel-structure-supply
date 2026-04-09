// src/app/api/loading-orders/[id]/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import {
  NEED_SUPPLEMENT_HOLD_CODE,
  type LoadingOrderSupplementHoldData,
} from "@/types/loading-order";
import {
  deleteLoadingOrder,
  getLoadingOrderDetailById,
  updateLoadingOrder,
} from "@/lib/loading-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import type { LoadingOrderUpdatePayload } from "@/types/loading-order";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseLoadingOrderId(value: string) {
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
    const loadingOrderId = parseLoadingOrderId(params.id);
    if (!loadingOrderId) {
      return NextResponse.json({ ok: false, msg: "装车单ID无效" }, { status: 400 });
    }

    const order = await getLoadingOrderDetailById(user.id, loadingOrderId);
    if (!order) {
      return NextResponse.json({ ok: false, msg: "装车单不存在" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, order });
  } catch (error) {
    console.error("获取装车单详情失败:", error);
    return NextResponse.json({ ok: false, msg: "获取装车单详情失败" }, { status: 500 });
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
    const loadingOrderId = parseLoadingOrderId(params.id);
    if (!loadingOrderId) {
      return NextResponse.json({ ok: false, msg: "装车单ID无效" }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as LoadingOrderUpdatePayload | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, msg: "请求参数无效" }, { status: 400 });
    }

    const order = await updateLoadingOrder(user.id, loadingOrderId, body);
    return NextResponse.json({ ok: true, msg: "装车单更新成功", order });
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === NEED_SUPPLEMENT_HOLD_CODE
    ) {
      const detail = error as Error & {
        code: string;
        data?: LoadingOrderSupplementHoldData;
      };
      console.error("更新装车单需要补差留货:", error);
      return NextResponse.json(
        {
          ok: false,
          code: detail.code,
          msg: detail.message,
          data: detail.data || null,
        },
        { status: 400 }
      );
    }
    const message = error instanceof Error ? error.message : "更新装车单失败";
    console.error("更新装车单失败:", error);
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
    const loadingOrderId = parseLoadingOrderId(params.id);
    if (!loadingOrderId) {
      return NextResponse.json({ ok: false, msg: "装车单ID无效" }, { status: 400 });
    }

    const result = await deleteLoadingOrder(user.id, loadingOrderId);
    return NextResponse.json({ ok: true, msg: "装车单已删除", data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "删除装车单失败";
    console.error("删除装车单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
