import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { deleteFavoriteList } from "@/lib/favorite-lists";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const allowed = await userHasFeaturePermission(user.id, "customer_quote_list");
    if (!allowed) {
      return NextResponse.json({ ok: false, msg: "当前账号未开通客户报价清单" }, { status: 403 });
    }

    const resolvedParams = await params;
    const listId = Number(resolvedParams.id);
    if (!Number.isInteger(listId) || listId <= 0) {
      return NextResponse.json({ ok: false, msg: "清单ID无效" }, { status: 400 });
    }

    const result = await deleteFavoriteList(user.id, listId);
    return NextResponse.json({ ok: true, msg: "清单已删除", data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "删除清单失败";
    console.error("删除客户报价清单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 500 });
  }
}
