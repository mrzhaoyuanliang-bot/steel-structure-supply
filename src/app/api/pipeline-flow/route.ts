import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { resolvePipelineFlow } from "@/lib/pipeline-flow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parsePositiveInt(value: string | null) {
  const num = Number(value || 0);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function parseDocType(value: string | null) {
  if (
    value === "contract" ||
    value === "hold" ||
    value === "inventory" ||
    value === "purchase" ||
    value === "payable" ||
    value === "loading" ||
    value === "delivery" ||
    value === "settlement" ||
    value === "payment" ||
    value === "purchasePayment" ||
    value === "profit"
  ) {
    return value;
  }
  return null;
}

function parsePreviewTarget(value: string | null) {
  if (
    value === "hold" ||
    value === "inventory" ||
    value === "purchase" ||
    value === "purchasePayment" ||
    value === "loading" ||
    value === "delivery"
  ) {
    return value;
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const docType = parseDocType(req.nextUrl.searchParams.get("docType"));
    const docId = parsePositiveInt(req.nextUrl.searchParams.get("docId"));
    const previewTarget = parsePreviewTarget(req.nextUrl.searchParams.get("previewTarget"));

    if (!docType || !docId) {
      return NextResponse.json({ ok: false, msg: "链路参数无效" }, { status: 400 });
    }

    const flow = await resolvePipelineFlow({
      userId: user.id,
      docType,
      docId,
      previewTarget,
    });

    if (!flow) {
      return NextResponse.json({ ok: false, msg: "未找到对应链路" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, flow });
  } catch (error) {
    console.error("获取流程链路失败:", error);
    return NextResponse.json({ ok: false, msg: "获取流程链路失败" }, { status: 500 });
  }
}
