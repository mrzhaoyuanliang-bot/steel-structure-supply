import { NextResponse } from "next/server";
import { getDB } from "@/lib/db";
import { OpenAI } from "openai";
import { prisma } from "@/lib/prisma";

/**
 * 仪表盘数据接口
 * 包含：
 *  - 今日上传统计
 *  - 总数统计
 *  - AI日报分析（通义千问）
 */
export async function GET() {
  try {
    // 使用Prisma查询一些数据
    const [productCount, newsCount] = await Promise.all([
      prisma.product.count(),
      prisma.news.count(),
    ]);

    let priceToday = 0;
    let favCount = 0;

    try {
      const db = await getDB();

      // 价格更新统计（今日）
      const [priceTodayRows] = await db.query(`
        SELECT COUNT(*) AS count FROM ProductPrice WHERE DATE(update_time) = CURDATE();
      `);
      priceToday = (priceTodayRows as Array<{ count: number }>)?.[0]?.count || (0 as any);

      // 收藏统计
      const [favCountRows] = await db.query(`SELECT COUNT(*) AS count FROM favorites;`);
      favCount = (favCountRows as Array<{ count: number }>)?.[0]?.count || (0 as any);

      // Note: Using connection pool, no need to manually close
    } catch (dbErr) {
      console.warn("⚠️ MySQL查询失败，使用默认值:", dbErr);
    }

    // ✅ 构造摘要数据
    const stats = {
      priceToday,
      productCount,
      favCount,
      newsCount,
    };

    // ✅ 调用通义千问 AI 生成日报分析
    const client = new OpenAI({
      apiKey: process.env.QWEN_API_KEY!,
      baseURL: process.env.QWEN_BASE_URL || "https://dashscope.aliyuncs.com/compatible-mode/v1",
    });

    const prompt = `
你是钢铁行业数据分析师，请基于以下数据生成一段 100 字左右的运营日报，用简洁中文输出。
今日上传价格表数量：${stats.priceToday}
产品总数：${stats.productCount}
收藏总数：${stats.favCount}
新闻资讯数量：${stats.newsCount}
要求内容风格专业、简洁，格式如：
"今日系统运行平稳，带钢与方管报价活跃，用户收藏量稳定增长……"
`;

    let aiReport = "AI 暂无分析结果。";
    try {
      const res = await client.chat.completions.create({
        model: process.env.QWEN_MODEL || "qwen-vl-plus",
        messages: [{ role: "user", content: prompt }],
      });
      aiReport = (res.choices?.[0]?.message as any)?.content || aiReport;
    } catch (aiErr) {
      console.warn("⚠️ AI日报分析调用失败：", aiErr);
    }

    return NextResponse.json({
      ok: true,
      data: { ...stats, aiReport },
    });
  } catch (err) {
    console.error("❌ Dashboard 数据获取失败：", err);
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 });
  }
}
