import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import {
  deleteContractCustomerProfile,
  getContractCustomerProfile,
} from "@/lib/contracts";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function assertContractPermission(userId: number) {
  const allowed = await userHasFeaturePermission(userId, "customer_quote_list");
  if (!allowed) {
    return NextResponse.json({ ok: false, msg: "当前账号未开通客户报价清单" }, { status: 403 });
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertContractPermission(user.id);
    if (denied) return denied;

    const customerName = req.nextUrl.searchParams.get("customerName");
    const buyerName = req.nextUrl.searchParams.get("buyerName");
    const profile = await getContractCustomerProfile(user.id, { customerName, buyerName });
    return NextResponse.json({ ok: true, profile });
  } catch (error) {
    console.error("获取合同客户档案失败:", error);
    return NextResponse.json({ ok: false, msg: "获取合同客户档案失败" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertContractPermission(user.id);
    if (denied) return denied;

    const buyerName = req.nextUrl.searchParams.get("buyerName");
    const customerName = req.nextUrl.searchParams.get("customerName");
    await deleteContractCustomerProfile(user.id, { customerName, buyerName });
    return NextResponse.json({ ok: true, msg: "客户档案已删除" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "删除客户档案失败";
    console.error("删除合同客户档案失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
