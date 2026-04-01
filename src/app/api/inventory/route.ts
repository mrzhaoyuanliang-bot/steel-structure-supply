// src/app/api/inventory/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { listInventories } from "@/lib/inventory";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseContractId(value: string | null) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function parseHoldOrderId(value: string | null) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }
    const allowed = await userHasFeaturePermission(user.id, "favorites.hold_order");
    if (!allowed) {
      return NextResponse.json({ ok: false, msg: "当前账号未开通库存链路" }, { status: 403 });
    }

    const contractId = parseContractId(req.nextUrl.searchParams.get("contractId"));
    const holdOrderId = parseHoldOrderId(req.nextUrl.searchParams.get("holdOrderId"));
    const rows = await listInventories(user.id, { contractId, holdOrderId });
    return NextResponse.json({ ok: true, rows });
  } catch (error) {
    console.error("获取库存列表失败:", error);
    return NextResponse.json({ ok: false, msg: "获取库存列表失败" }, { status: 500 });
  }
}
