import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { getFavoriteDrafts, replaceFavoriteDrafts } from "@/lib/favorite-drafts";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseListId(value: string | null) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

async function assertListAccess(userId: number, listId: number | null) {
  if (!listId) return null;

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

    const listId = parseListId(req.nextUrl.searchParams.get("listId"));
    const denied = await assertListAccess(user.id, listId);
    if (denied) return denied;

    const drafts = await getFavoriteDrafts(user.id, listId);
    return NextResponse.json({ ok: true, drafts });
  } catch (error) {
    console.error("获取收藏数量草稿失败:", error);
    return NextResponse.json({ ok: false, msg: "获取收藏数量草稿失败" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const body = (await req.json().catch(() => null)) as
      | {
          listId?: unknown;
          drafts?: unknown;
        }
      | null;

    const listId = parseListId(body?.listId == null ? null : String(body.listId));
    const denied = await assertListAccess(user.id, listId);
    if (denied) return denied;

    const drafts = await replaceFavoriteDrafts(user.id, listId, body?.drafts);

    return NextResponse.json({ ok: true, drafts });
  } catch (error) {
    console.error("保存收藏数量草稿失败:", error);
    return NextResponse.json({ ok: false, msg: "保存收藏数量草稿失败" }, { status: 500 });
  }
}
