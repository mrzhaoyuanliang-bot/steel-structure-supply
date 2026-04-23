import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { listPurchaseOrdersByUser } from "@/lib/purchase-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parsePositiveInt(value: string | null, fallback = 0) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : fallback;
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

    const items = await listPurchaseOrdersByUser(user.id, {
      contractId: parsePositiveInt(req.nextUrl.searchParams.get("contractId")) || null,
    });

    return NextResponse.json({ ok: true, items });
  } catch (error) {
    console.error("获取进货单列表失败:", error);
    return NextResponse.json({ ok: false, msg: "获取进货单列表失败" }, { status: 500 });
  }
}
