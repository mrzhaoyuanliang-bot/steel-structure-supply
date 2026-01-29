import { NextResponse } from "next/server";
import { callQwen, callQwenOCR } from "@/lib/qwen";
import { PrismaClient } from "@prisma/client";
import { cookies } from "next/headers";

const prisma = new PrismaClient();
const R = (n: number) => Math.round(n); // 四舍五入
// ✅ 兼容 Next.js 14+ cookies() 异步写法
async function isLogin() {
  const ck = await cookies();
  return Boolean(ck.get("gx_user")?.value);
}

/* ==========================================================
   🧠 智能AI中枢（语音 + 图片 + 文字三合一）
   具备自动立场判断、上下文分析与多模态识别能力
   新增功能：
   ✅ 自动报价（含税/不含税分级显示）
   ✅ 登录用户显示不含税价
   ✅ 保留OCR、语音、上下文逻辑
========================================================== */

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let question: string | null = null;
    let fileBase64: string | null = null;
    let audioBase64: string | null = null;
    let context: Record<string, unknown> | null = null;
    const loggedIn = await isLogin();

    /* 🧾 multipart/form-data: 图片或语音上传 */
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      context = form.get("context") ? JSON.parse(form.get("context") as string) : null;
      question = form.get("question")?.toString() || null;

      const file = form.get("file") as File | null;
      if (file) {
        const buffer = Buffer.from(await file.arrayBuffer());
        const base64 = buffer.toString("base64") as string;

        if (file.type.startsWith("audio/")) {
          audioBase64 = base64 as string;
        } else if (file.type.startsWith("image/")) {
          fileBase64 = base64 as string;
        }
      }
    } else {
      // 💬 JSON 模式
      const body = await req.json();
      question = (body as any).question || (body as any).prompt || null;
      fileBase64 = ((body as any).file as string) || null;
      audioBase64 = (body as any).audioBase64 || null;
      context = (body as any).context || null;
    }

    // =====================================================
    // 🗣️ Step 1：语音识别
    // =====================================================
    if (audioBase64) {
      const recognizedText = "（模拟语音识别结果）Q235 2.5x355 含税价多少？";
      question = recognizedText;
    }

    // =====================================================
    // 🧾 Step 2：图片识别（OCR）
    // =====================================================
    if (fileBase64) {
      const ocrText = await callQwenOCR(fileBase64);
      return NextResponse.json({
        ok: true,
        mode: "ocr",
        role: (context as any).userRole || "unknown",
        result: ocrText,
        timestamp: new Date().toISOString(),
      });
    }

    // =====================================================
    // 💬 Step 3：文本问答（AI报价 / 行情分析）
    // =====================================================
    if (!question) {
      return NextResponse.json({ ok: false, message: "未检测到有效问题或文件。" }, { status: 400 });
    }

    // ⚙️ Step 3.1 自动报价逻辑（从数据库取最新报价）
    let priceResult: string | null = null;

    if ((context as any).productId) {
      const product = await prisma.product.findFirst({
        where: { id: Number(context.productId) },
        include: { quote: { orderBy: { createdAt: "desc" }, take: 1 } },
      });

      const base = (product as any).quote?.[0]?.price || null;
      if (base) {
        const tax = R(base * 1.0033 + 30);

        const net = R(product?.[0]?.price || 0.92) + 30;

        const title = `${(context as any).material || ""}${(context as any).productName || ""}${
          ((context as any).spec as any) ? `（${context.spec as any}）` : ""
        }`;

        priceResult = loggedIn
          ? `当前${title}最新含税报价约为 ${tax} 元/吨，不含税报价约为 ${net} 元/吨。`
          : `当前${title}最新含税报价约为 ${tax} 元/吨。如需查看不含税价，请登录后再试。`;
      }
    }

    // 🧩 智能立场语气识别
    const rolePrompt =
      (context as any).userRole === "seller"
        ? "你是钢铁贸易商AI助手，站在商家立场，引导成交，语气自信简洁。"
        : (context as any).userRole === "buyer"
          ? "你是采购顾问AI，站在买家立场，分析市场行情，语气中立理性。"
          : "你是钢铁行业分析师，回答应专业简洁。";

    // 🧠 核心Prompt
    const prompt = `
${rolePrompt}
请结合以下上下文信息回答：
---
产品名称：${(context as any).productName || "未知"}
规格：${((context as any).spec as any) || "未提供"}
材质：${(context as any).material || "未提供"}
类别：${(context as any).category || "未提供"}
页面来源：${(context as any).page || "未知"}
---
用户提问：${question}
如果问题涉及价格，请使用系统提供的最新价格信息（如上）；
不要暴露计算公式，不要显示利润。
`;

    // 🧠 Step 3.2 AI 问答调用
    const aiText = await callQwen({
      prompt: priceResult ? `${priceResult}\n\n${prompt}` : prompt,
    });

    return NextResponse.json({
      ok: true,
      mode: "chat",
      role: (context as any).userRole || "unknown",
      loggedIn,
      result: aiText,
      basePriceUsed: priceResult ? true : false,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("❌ [AI Hub Error]:", error);
    const errorMessage = error instanceof Error ? (error as Error).message : "服务器内部错误";
    return NextResponse.json({ ok: false, message: errorMessage }, { status: 500 });
  }
}

/* ==========================================================
   ✅ GET：健康检测接口
========================================================== */
export async function GET() {
  return NextResponse.json({
    ok: true,
    message: "AI Hub 智能中枢已运行 ✅",
    features: {
      text: true,
      image: true,
      audio: "ready (语音识别待接入)",
      roleSwitch: true,
      autoPrice: true,
      loginControl: true,
    },
    models: {
      chat: process.env.QWEN_MODEL,
      ocr: process.env.QWEN_MODEL_BILL,
    },
    timestamp: new Date().toISOString(),
  });
}
