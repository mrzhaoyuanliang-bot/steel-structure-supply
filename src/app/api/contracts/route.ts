// src/app/api/contracts/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { WebsiteContractWriteBlockedError } from "@/lib/contract-write-access";
import { createContract, listContractsByUser } from "@/lib/contracts";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import type { CreateContractPayload } from "@/types/contract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function assertContractPermission(userId: number) {
  const allowed = await userHasFeaturePermission(userId, "customer_quote_list");
  if (!allowed) {
    return NextResponse.json({ ok: false, msg: "当前账号未开通客户报价清单" }, { status: 403 });
  }
  return null;
}

function parsePositiveInt(value: string | null, fallback: number) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : fallback;
}

function parseOptionalPositiveInt(value: string | null) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertContractPermission(user.id);
    if (denied) return denied;

    const page = parsePositiveInt(req.nextUrl.searchParams.get("page"), 1);
    const pageSize = parsePositiveInt(req.nextUrl.searchParams.get("pageSize"), 20);
    const keyword = req.nextUrl.searchParams.get("keyword");
    const status = req.nextUrl.searchParams.get("status");
    const sourceFavoriteListId = parseOptionalPositiveInt(
      req.nextUrl.searchParams.get("sourceFavoriteListId")
    );
    const result = await listContractsByUser(user.id, {
      page,
      pageSize,
      keyword,
      status,
      sourceFavoriteListId,
    });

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
    console.error("获取合同列表失败:", error);
    return NextResponse.json({ ok: false, msg: "获取合同列表失败" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertContractPermission(user.id);
    if (denied) return denied;

    const body = (await req.json().catch(() => null)) as CreateContractPayload | null;
    if (!body || !Array.isArray(body.items)) {
      return NextResponse.json({ ok: false, msg: "请求参数无效" }, { status: 400 });
    }

    const order = await createContract(user.id, body);
    return NextResponse.json({ ok: true, msg: "合同创建成功", order });
  } catch (error) {
    const message = error instanceof Error ? error.message : "创建合同失败";
    console.error("创建合同失败:", error);
    return NextResponse.json(
      {
        ok: false,
        msg: message,
        code: error instanceof WebsiteContractWriteBlockedError ? error.code : "INVALID_REQUEST",
      },
      { status: error instanceof WebsiteContractWriteBlockedError ? error.status : 400 }
    );
  }
}
