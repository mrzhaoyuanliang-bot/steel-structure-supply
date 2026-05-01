/**
 * ========================================
 * 🚀 自动 SEO 更新脚本（v3.0，AI版）
 * 功能：
 *  - 自动生成运行时 SEO JSON
 *  - 从新闻目录中提取最新标题
 *  - 调用通义千问 AI 自动撰写SEO描述
 *  - 写入日志（保留历史记录）
 * ========================================
 */

import fs from "fs";
import path from "path";
import OpenAI from "openai"; // ✅ 新增：通义千问兼容接口
import { PrismaClient } from "@prisma/client";

// ===== 环境变量 =====
const QWEN_API_KEY = process.env.QWEN_API_KEY!;
const client = new OpenAI({
  apiKey: QWEN_API_KEY,
  baseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1",
});

// ===== 路径设置 =====
const LOG_PATH = path.resolve("public/logs/seo-log.json");
const SEO_META_PATH = path.resolve("public/logs/seo-meta.json");
const prisma = new PrismaClient();

// ===== 当前时间（北京时间） =====
const now = new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });

// ===== 获取最新新闻标题 =====
let latestNewsTitle = "暂无新闻";

async function fetchLatestNewsTitle() {
  try {
    const latest = await prisma.news.findFirst({
      where: {
        OR: [{ status: null }, { status: "published" }],
      },
      orderBy: { createdAt: "desc" },
      select: { title: true },
    });
    if (latest?.title) latestNewsTitle = latest.title;
  } catch (err) {
    console.log("⚠️ 新闻提取失败：", err);
  }
}

// ===== 构造关键词与价格信息 =====
const keywords = ["方管", "镀锌方管", "带钢", "镀锌带钢", "角钢", "槽钢", "H型钢", "热轧带钢"];
const priceSummary = `截至 ${now}，镀锌带钢价格较昨日上涨 20 元/吨。`;

// ===== 调用通义千问 AI 生成SEO描述 =====
async function generateAISummary() {
  try {
    const prompt = `
你是钢铁行业SEO优化专家。
请根据以下信息，生成一段用于SEO的网页描述，要求自然流畅、包含产品名、市场走势、新闻简述和行业语气。
数据如下：
- 新闻标题：${latestNewsTitle}
- 当前价格走势：${priceSummary}
- 产品关键词：${keywords.join("、")}
输出简洁一段（80~120字以内），适合放在网页description中。
`;

    const res = await client.chat.completions.create({
      model: "qwen-plus",
      messages: [
        { role: "system", content: "你是一名专业的SEO行业优化助手。" },
        { role: "user", content: prompt },
      ],
    });

    const text = res.choices[0].message?.content?.trim() || "钢铁市场平稳运行。";
    return text.replace(/\n/g, " ");
  } catch (err) {
    console.error("❌ AI生成失败：", err);
    return "钢铁行情整体平稳，局部小幅回升，需求保持活跃。";
  }
}

// ===== 主执行逻辑 =====
async function main() {
  try {
    await fetchLatestNewsTitle();
    const aiSummary = await generateAISummary();

    const homeMeta = {
      title: `天津市钢信通商贸有限公司 | ${keywords.slice(0, 4).join("、")} 等钢材信息报价平台`,
      description: `${priceSummary} 最新新闻：${latestNewsTitle}。${aiSummary} 专业提供方管、带钢、角钢、槽钢、H型钢报价与资讯。`,
      keywords,
      latestNewsTitle,
      priceSummary,
      lastUpdate: now,
    };

    fs.mkdirSync(path.dirname(SEO_META_PATH), { recursive: true });
    fs.writeFileSync(SEO_META_PATH, JSON.stringify({ home: homeMeta }, null, 2), "utf-8");

    // ✅ 写入日志
    let logHistory: any[] = [];
    try {
      if (fs.existsSync(LOG_PATH)) {
        const existing = fs.readFileSync(LOG_PATH, "utf-8");
        const parsed = JSON.parse(existing);
        logHistory = Array.isArray(parsed) ? parsed : [parsed];
      }
    } catch {}
    fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
    logHistory.unshift({ time: now, keywords, latestNewsTitle, priceSummary, aiSummary });
    if (logHistory.length > 10) logHistory = logHistory.slice(0, 10);
    fs.writeFileSync(LOG_PATH, JSON.stringify(logHistory, null, 2), "utf-8");

    console.log("✅ SEO 信息已自动更新：", now);
    console.log("🧠 AI 生成摘要：", aiSummary);
  } finally {
    await prisma.$disconnect();
  }
}

main();
