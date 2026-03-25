// src/app/api/delivery-orders/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { createDeliveryOrder, listDeliveryOrdersByUser } from "@/lib/delivery-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import type { DeliveryOrderCreatePayload } from "@/types/delivery-order";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function assertHoldOrderPermission(userId: number) {
  const allowed = await userHasFeaturePermission(userId, "favorites.hold_order");
  if (!allowed) {
    return NextResponse.json({ ok: false, msg: "当前账号未开通留货清单" }, { status: 403 });
  }
  return null;
}

function parsePositiveInt(value: string | null, fallback: number) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : fallback;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const page = parsePositiveInt(req.nextUrl.searchParams.get("page"), 1);
    const pageSize = parsePositiveInt(req.nextUrl.searchParams.get("pageSize"), 20);
    const keyword = req.nextUrl.searchParams.get("keyword");
    const status = req.nextUrl.searchParams.get("status");
    const result = await listDeliveryOrdersByUser(user.id, { page, pageSize, keyword, status });

    return NextResponse.json({
      ok: true,
      items: result.items,
      pagination: {
        page: result.page,
        pageSize: result.pageSize,
        total: result.total,
      },
    });
  } catch (error) {
    console.error("获取发货单列表失败:", error);
    return NextResponse.json({ ok: false, msg: "获取发货单列表失败" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const body = (await req.json().catch(() => null)) as DeliveryOrderCreatePayload | null;
    if (!body || typeof body !== "object" || !Array.isArray(body.loadingOrderIds)) {
      return NextResponse.json({ ok: false, msg: "请求参数无效" }, { status: 400 });
    }

    const order = await createDeliveryOrder(user.id, body);
    return NextResponse.json({ ok: true, msg: "发货单创建成功", order });
  } catch (error) {
    const message = error instanceof Error ? error.message : "创建发货单失败";
    console.error("创建发货单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}

