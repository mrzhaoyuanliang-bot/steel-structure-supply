import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import {
  createFavoriteList,
  listFavoriteListsByUser,
  overwriteFavoriteListWithCurrentFavorites,
} from "@/lib/favorite-lists";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireAuthorizedUser() {
  const user = await getUserFromRequest();
  if (!user?.id) {
    return {
      ok: false as const,
      response: NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 }),
    };
  }

  const allowed = await userHasFeaturePermission(user.id, "customer_quote_list");
  if (!allowed) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { ok: false, msg: "当前账号未开通客户报价清单" },
        { status: 403 }
      ),
    };
  }

  return { ok: true as const, user };
}

export async function GET() {
  try {
    const auth = await requireAuthorizedUser();
    if (!auth.ok) return auth.response;

    const lists = await listFavoriteListsByUser(auth.user.id);
    return NextResponse.json({ ok: true, lists });
  } catch (error) {
    console.error("获取客户报价清单失败:", error);
    return NextResponse.json({ ok: false, msg: "获取客户报价清单失败" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthorizedUser();
    if (!auth.ok) return auth.response;

    const body = (await req.json().catch(() => null)) as { name?: unknown; mode?: unknown } | null;
    const name = String(body?.name || "").trim();
    const mode = String(body?.mode || "create").trim();

    if (!name) {
      return NextResponse.json({ ok: false, msg: "清单名称不能为空" }, { status: 400 });
    }

    if (mode === "save") {
      const list = await overwriteFavoriteListWithCurrentFavorites({
        userId: auth.user.id,
        name,
      });
      return NextResponse.json({ ok: true, msg: "清单保存成功", list });
    }

    const list = await createFavoriteList(auth.user.id, name);
    return NextResponse.json({ ok: true, msg: "清单创建成功", list });
  } catch (error) {
    const message = error instanceof Error ? error.message : "客户报价清单保存失败";
    console.error("创建客户报价清单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 500 });
  }
}
