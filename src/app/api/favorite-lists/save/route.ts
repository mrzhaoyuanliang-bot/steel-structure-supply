import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { overwriteFavoriteListWithCurrentFavorites } from "@/lib/favorite-lists";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const allowed = await userHasFeaturePermission(user.id, "customer_quote_list");
    if (!allowed) {
      return NextResponse.json({ ok: false, msg: "当前账号未开通客户报价清单" }, { status: 403 });
    }

    const body = (await req.json().catch(() => null)) as
      | {
          listId?: unknown;
          name?: unknown;
        }
      | null;

    const rawListId = Number(body?.listId);
    const listId = Number.isInteger(rawListId) && rawListId > 0 ? rawListId : null;
    const name = String(body?.name || "").trim();

    const list = await overwriteFavoriteListWithCurrentFavorites({
      userId: user.id,
      listId,
      name,
    });

    return NextResponse.json({ ok: true, msg: "清单保存成功", list });
  } catch (error) {
    const message = error instanceof Error ? error.message : "保存清单失败";
    console.error("保存客户报价清单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 500 });
  }
}
