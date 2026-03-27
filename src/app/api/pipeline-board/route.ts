import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { getPipelineBoardData } from "@/lib/pipeline-flow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const data = await getPipelineBoardData(user.id);
    return NextResponse.json({ ok: true, ...data });
  } catch (error) {
    console.error("获取流程看板失败:", error);
    return NextResponse.json({ ok: false, msg: "获取流程看板失败" }, { status: 500 });
  }
}
