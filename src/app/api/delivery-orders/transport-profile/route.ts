import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { getDeliveryTransportProfile } from "@/lib/delivery-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parsePositiveInt(value: string | null) {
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

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const profile = await getDeliveryTransportProfile(user.id, {
      truckPlate: req.nextUrl.searchParams.get("truckPlate"),
      driverPhone: req.nextUrl.searchParams.get("driverPhone"),
      driverName: req.nextUrl.searchParams.get("driverName"),
      excludeDeliveryOrderId: parsePositiveInt(req.nextUrl.searchParams.get("excludeId")),
    });

    return NextResponse.json({ ok: true, profile });
  } catch (error) {
    console.error("获取运输信息档案失败:", error);
    return NextResponse.json({ ok: false, msg: "获取运输信息档案失败" }, { status: 500 });
  }
}
