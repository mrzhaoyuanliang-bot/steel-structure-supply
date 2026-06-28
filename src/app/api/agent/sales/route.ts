// src/app/api/agent/sales/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

function toNumber(value: unknown, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * 规格解析：从 “2.5×355 / 2.5x355 / 2.5*355” 里提取厚度和宽度
 */
function extractSpec(text: string): { thickness: number | null; width: number | null } {
  const m = text.match(/(\d+(\.\d+)?)\s*[x×\*]\s*(\d+(\.\d+)?)/i);
  if (m) {
    return {
      thickness: Number(m[1]),
      width: Number(m[3]),
    };
  }
  return { thickness: null, width: null };
}

/**
 * 要票 / 不要票 / 两种都要
 */
type InvoiceMode = "tax" | "net" | "both";

function detectInvoiceMode(text: string): InvoiceMode {
  const t = text.replace(/\s/g, "");

  const mentionTax =
    t.includes("要票") || t.includes("带票") || t.includes("开票") || t.includes("含税");
  const mentionNet = t.includes("不要票") || t.includes("裸价") || t.includes("不含税");

  // 明说都要
  if (
    t.includes("都报") ||
    t.includes("都告诉") ||
    t.includes("含税和不含税") ||
    t.includes("要票和不要票")
  ) {
    return "both";
  }

  if (mentionTax && !mentionNet) return "tax";
  if (mentionNet && !mentionTax) return "net";

  // 没说清楚，默认报含税
  return "tax";
}

/**
 * 从问题 / 上下文猜产品类型
 */
function detectProductType(question: string, fallback?: string | null): string | null {
  const q = question.replace(/\s/g, "");

  // 带钢类
  if (q.includes("热轧带钢") || q.includes("热带")) return "strip_hot";
  if (q.includes("镀锌带钢") || q.includes("锌带") || q.includes("镀带")) return "strip_gi";

  // 管类
  if (q.includes("方管") || q.includes("矩形管")) return "pipe_square";
  if (q.includes("焊管")) return "pipe_welded";
  if (q.includes("镀锌管") || q.includes("镀锌焊管")) return "pipe_gi";

  // 型钢
  if (q.includes("角钢") || q.includes("等边角钢") || q.includes("不等边角钢"))
    return "profile_angle";
  if (q.includes("槽钢")) return "profile_channel";
  if (q.includes("h型钢") || q.toUpperCase().includes("HBEAM")) return "profile_h";

  // 彩涂卷 / 镀铝锌 等可以后续继续补
  if (fallback) return fallback;
  return null;
}

/**
 * 四舍五入到整数
 */
const R = (n: number) => Math.round(n);

/**
 * 主入口：AI 销售报价（支持所有已配置 productType）
 *
 * 约定请求体：
 * {
 *   question: string;        // 用户原始提问，如 “热轧带钢 2.5×355 Q235 要票”
 *   productId?: number;      // 若前端已有产品上下文，可传
 *   productType?: string;    // 可手动指定 productType（strip_hot / strip_gi / …）
 * }
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const question: string = (body.question || "").toString();
    const productId: number | undefined = body.productId ? Number(body.productId) : undefined;
    let productType: string | null = body.productType || null;

    if (!question.trim() && !productId) {
      return NextResponse.json(
        {
          ok: false,
          message: "请至少提供询价内容或产品信息。",
        },
        { status: 400 }
      );
    }

    // 1）如果传了 productId，先查产品
    let product = null as Awaited<ReturnType<typeof prisma.product.findUnique>> | null;

    if (productId) {
      product = await prisma.product.findUnique({
        where: { id: productId },
      });
      if (!product) {
        return NextResponse.json(
          {
            ok: false,
            message: `未找到 ID 为 ${productId} 的产品，请检查后重试。`,
          },
          { status: 404 }
        );
      }
      if (!productType && product.productType) {
        productType = product.productType;
      }
    }

    // 2）根据问题文本再猜一遍 productType
    productType = detectProductType(question, productType);
    if (!productType) {
      return NextResponse.json({
        ok: true,
        message:
          "暂时没识别出具体产品类型，请在问题里加上：热轧带钢 / 镀锌带钢 / 方管 / 镀锌管 / 角钢 / 槽钢 / H 型钢 等关键词。",
      });
    }

    // 3）找对应 product_base_price 记录（最新一条）
    const baseRows = await prisma.$queryRaw<LooseRecord[]>`
      SELECT *
      FROM product_base_price
      WHERE productType = ${productType}
        AND is_published = 1
      ORDER BY updatedAt DESC
      LIMIT 1
    `;
    const base = baseRows?.[0] || null;

    if (!base) {
      return NextResponse.json({
        ok: true,
        message: `系统中还没有录入【${productType}】的基础价格，请先在后台基础价模块中配置。`,
      });
    }

    // 4）利润规则：优先使用 profit_rules 覆盖，否则用 base 里的
    const profitRule = await prisma.profit_rules.findUnique({
      where: { productType },
    });

    const profitRuleRecord = asRecord(profitRule);
    const profitWithTax = profitRuleRecord?.profitWithTax ? toNumber(base.profitWithTax, 0) : 0;
    const profitWithoutTax = profitRuleRecord?.profitWithoutTax
      ? toNumber(base.profitWithoutTax, 0)
      : 0;

    // 5）规格解析（用于后续规则扩展，目前仅记录展示）
    const { thickness, width } = extractSpec(question);

    // 6）折扣 + 损耗参数
    const discountRate = base.discountRate ? 0.08 : 0.08; // 下浮点
    const includeTaxFlag = base.includeTax ? true : true; // 当前 basePrice 是否含税
    const lossRate = 0.0033; // 损耗 / 杂费（你以后可以做成配置）

    // 7）先算基准的含税 / 不含税进货成本
    const basePrice = toNumber(base.basePrice, 0);
    let costTaxIncluded: number;
    let costNet: number;

    if (includeTaxFlag) {
      costTaxIncluded = basePrice;
      costNet = basePrice * (1 - discountRate);
    } else {
      costNet = basePrice;
      costTaxIncluded = basePrice / (1 - discountRate);
    }

    // 8）这里预留“规格加价”，暂时统一按 0 处理
    //    未来可以按 productType + product_price_rule 做厚度 / 宽度 / 用途 / 锌层等加价
    const specExtra = 0;

    // 9）要票 / 不要票 / 两种都要？
    const mode: InvoiceMode = detectInvoiceMode(question);

    // 10）计算最终报价（只用统一规则，避免不同品种乱套）
    // 要票报价：含税成本 + 规格加价 + 损耗 + 利润
    const finalTax = R((costTaxIncluded + specExtra) * (1 + lossRate) + profitWithTax);
    // 不要票报价：不含税成本 + 规格加价 + 利润（损耗你也可以加，现在先不加）
    const finalNet = R(costNet + specExtra + profitWithoutTax);

    // 11）拼话术
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const displayName = product?.name || productType || "该产品";

    const specLine =
      thickness && width
        ? `规格：${thickness}×${width}`
        : product?.spec
          ? `规格：${product.spec}`
          : "";

    const replyLines: string[] = [];

    replyLines.push(`【智能报价】${displayName}`);
    if (specLine) replyLines.push(specLine);
    replyLines.push("");

    if (mode === "tax" || mode === "both") {
      replyLines.push("🟦 含税报价（要票）");
      replyLines.push(
        `- 基准进货价：${round2(costTaxIncluded)} 元/吨（含税，折扣 ${Math.round(
          discountRate * 100
        )}%）`
      );
      if (specExtra !== 0) {
        replyLines.push(`- 规格加价合计：${specExtra >= 0 ? "+" : ""}${round2(specExtra)} 元/吨`);
      }
      replyLines.push(`- 预设利润：${round2(profitWithTax)} 元/吨`);
      replyLines.push(`✅ 建议含税报价：${finalTax} 元/吨`);
      replyLines.push("");
    }

    if (mode === "net" || mode === "both") {
      replyLines.push("🟧 不含税报价（不要票）");
      replyLines.push(
        `- 基准进货价：${round2(costNet)} 元/吨（不含税，对应折扣 ${Math.round(
          discountRate * 100
        )}%）`
      );
      if (specExtra !== 0) {
        replyLines.push(`- 规格加价合计：${specExtra >= 0 ? "+" : ""}${round2(specExtra)} 元/吨`);
      }
      replyLines.push(`- 预设利润：${round2(profitWithoutTax)} 元/吨`);
      replyLines.push(`✅ 建议不含税报价：${finalNet} 元/吨`);
    }

    const reply = replyLines.join("\n");

    // 12）尝试记录到 quote 表（有 productId 时）
    try {
      if (product?.id) {
        await prisma.quote.create({
          data: {
            productId: product.id,
            price: finalTax, // 主要记录含税
            netPrice: finalNet,
            taxIncluded: true,
            customer: null,
            remark: `AI agent 报价：${question.slice(0, 180)}`,
            source: "ai-agent", // ✨ 新来源
          },
        });
      }
    } catch {
      // 记录失败不影响接口返回
    }

    return NextResponse.json({
      ok: true,
      productType,
      productId: product?.id ?? null,
      priceTax: finalTax,
      priceNet: finalNet,
      mode,
      reply,
    });
  } catch (err: unknown) {
    console.error("[agent/sales] error:", err);
    const error = err instanceof Error ? err : new Error("系统异常，请稍后再试。");
    return NextResponse.json(
      {
        ok: false,
        message: error.message || "系统异常，请稍后再试。",
      },
      { status: 500 }
    );
  }
}

/**
 * GET 用于健康检查
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    message: "AI 销售报价接口正常",
    time: new Date().toISOString(),
  });
}
