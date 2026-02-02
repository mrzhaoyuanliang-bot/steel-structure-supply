// src/app/api/admin/ai-sales/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

/**
 * 判断是否登录
 */
async function isLoggedIn() {
  const jar = await import("next/headers").then((m) => m.cookies());
  return Boolean(jar.get("gx_user")?.value || jar.get("session")?.value || jar.get("token")?.value);
}

/**
 * 调用真实价格引擎：/api/admin/price-preview
 */
async function getPreviewPrice(productId: number, ctx: Record<string, unknown>) {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}/api/admin/price-preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId,
        ...ctx,
      }),
    });

    const data = (await res.json().catch(() => null)) as unknown;
    const dataRecord =
      data && typeof data === "object" ? (data as Record<string, unknown>) : null;
    if (!dataRecord?.ok) return null;
    const result =
      dataRecord.result && typeof dataRecord.result === "object"
        ? (dataRecord.result as Record<string, unknown>)
        : null;
    const taxed = typeof result?.finalPrice === "number" ? result.finalPrice : null;
    const net = typeof result?.finalPriceNet === "number" ? result.finalPriceNet : null;
    return {
      taxed,
      net,
      meta: result,
    };
  } catch (e) {
    console.error("❌ price-preview 调用失败：", e);
    return null;
  }
}

/**
 * 主接口：AI 销售助手（生成报价 + 保存 quote）
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as unknown;
    const bodyRecord =
      body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const question = typeof bodyRecord.question === "string" ? bodyRecord.question : "";
    const context =
      bodyRecord.context && typeof bodyRecord.context === "object"
        ? (bodyRecord.context as Record<string, unknown>)
        : {};

    const loggedIn = await isLoggedIn();

    // 1) 找产品
    let product = null;

    if (context.productId) {
      product = await prisma.product.findUnique({
        where: { id: Number(context.productId) },
      });
    } else if (context.productName) {
      product = await prisma.product.findFirst({
        where: {
          name: { contains: String(context.productName) },
        },
      });
    }

    if (!product) {
      return NextResponse.json({
        ok: false,
        answer: "没有找到匹配的产品，请提供产品名称或规格。",
      });
    }

    // 2) 调用真实 price-preview 计算价格
    const pv = await getPreviewPrice(product.id, context);

    if (!pv) {
      return NextResponse.json({
        ok: true,
        answer:
          `已收到您的询价：${product.name}。\n` +
          `当前暂无最新报价，请稍后再试，或发送价格表给我。`,
      });
    }

    const taxed = pv.taxed ?? 0;
    const net = loggedIn ? pv.net ?? null : null;

    // 3) 文案
    const spec = product.spec ? ` ${product.spec}` : "";
    const place = "天津地区";

    let answer = "";

    if (loggedIn) {
      answer =
        `当前${place}「${product.name}${spec}」价格：\n` +
        `• 含税价：${taxed} 元/吨\n` +
        `• 不含税：${net} 元/吨\n` +
        `（价格实时变动，以最终锁价为准）`;
    } else {
      answer =
        `当前${place}「${product.name}${spec}」含税参考价约 ${taxed} 元/吨。\n` +
        `如需不含税价格，请先登录账户。`;
    }

    // 4) 保存报价记录（quote）
    await prisma.quote.create({
      data: {
        productId: product.id,
        price: taxed,
        netPrice: net,
        remark: null,
        taxIncluded: true,
        source: "ai-sales", // ✔ 你数据库里的字段
      },
    });

    // 5) 可选：写入 product.ai_context（方便后续智能分析）
    if (product) {
      // 先把原来的 ai_context 安全转为对象
      const prevContext =
        product.ai_context &&
        typeof product.ai_context === "object" &&
        !Array.isArray(product.ai_context)
          ? (product.ai_context as Prisma.InputJsonObject)
          : {};
      const nextContext = {
        ...prevContext,
        last_ai_preview: {
          question,
          context: (context as Prisma.InputJsonValue) ?? null,
          result: (pv.meta as Prisma.InputJsonValue) ?? null,
          time: new Date().toISOString(),
        },
      } as Prisma.InputJsonValue;

      await prisma.product.update({
        where: { id: product.id },
        data: {
          ai_context: nextContext,
        },
      });
    }

    return NextResponse.json({
      ok: true,
      answer,
      canSeeNet: loggedIn,
    });
  } catch (err) {
    console.error("[ai-sales] 错误:", err);
    const errorMessage = err instanceof Error ? err.message : "服务异常";
    return NextResponse.json({ ok: false, message: errorMessage }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    message: "AI 销售助手 API 正常",
    time: new Date().toISOString(),
  });
}
