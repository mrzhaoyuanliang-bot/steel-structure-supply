/**
 * 自动生成钢材行业新闻（通义千问 Qwen-VL-Plus 版本）
 * -------------------------------------------------------
 * 环境依赖：
 *   npm install openai dotenv @prisma/client
 * -------------------------------------------------------
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import { OpenAI } from "openai";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const client = new OpenAI({
  apiKey: process.env.QWEN_API_KEY || process.env.DASHSCOPE_API_KEY,
  baseURL: process.env.QWEN_BASE_URL || "https://dashscope.aliyuncs.com/compatible-mode/v1",
});

async function generateNews() {
  try {
    const today = new Date().toISOString().split("T")[0];
    console.log(`📰 正在生成行业新闻（${today}）...`);

    // ✅ 提示词：让通义生成结构化JSON
    const prompt = `
你是一名资深中国钢铁行业分析师，请生成今日钢铁市场简报，要求：
- 内容涉及带钢、方管、镀锌带钢、角钢、原材料行情；
- 涵盖市场走势、价格趋势、政策影响；
- 输出为 JSON 数组，每个对象含以下字段：
[
  {
    "title": "今日钢价稳中偏强：带钢市场活跃",
    "date": "${today}",
    "desc": "今日国内钢市运行平稳，主要地区价格小幅上调..."
  }
]`;

    // ✅ 调用通义 Qwen-VL-Plus
    const completion = await client.chat.completions.create({
      model: process.env.QWEN_MODEL || "qwen-vl-plus",
      messages: [
        {
          role: "user",
          content: [{ type: "text", text: prompt }],
        },
      ],
    });

    // ✅ 多层兼容（通义返回格式不统一）
    const rawContent =
      (completion?.choices?.[0]?.message?.content as any)?.[0]?.text ||
      (completion?.choices?.[0]?.message?.content as string) ||
      (completion as any)?.output_text ||
      (completion as any)?.message?.content?.[0]?.text ||
      "";

    console.log("🧾 通义返回原始内容：", rawContent.slice(0, 300), "...");

    // ✅ 提取JSON字符串
    const jsonText = rawContent.match(/\[.*\]/s)?.[0];
    if (!jsonText) throw new Error("未找到有效JSON格式内容");

    const newsList = JSON.parse(jsonText);
    if (!Array.isArray(newsList) || newsList.length === 0)
      throw new Error("解析失败：新闻数组为空");

    // ✅ 写入 JSON 文件
    const filePath = path.resolve("./public/logs/unified-news.json");
    const oldData = fs.existsSync(filePath) ? JSON.parse(fs.readFileSync(filePath, "utf8")) : [];

    const updated = [...newsList, ...oldData].slice(0, 30);
    fs.writeFileSync(filePath, JSON.stringify(updated, null, 2), "utf8");

    console.log(`✅ 成功生成 ${newsList.length} 条新闻，已写入 unified-news.json`);

    // ✅ （可选）写入数据库
    for (const item of newsList) {
      await prisma.news.create({
        data: {
          title: item.title,
          content: item.desc,
          date: new Date(item.date),
          category: "行业新闻",
          status: "published",
        },
      });
    }

    console.log("✅ 数据已同步到数据库");
  } catch (err) {
    console.error("❌ 生成新闻失败：", (err as Error).message);
  } finally {
    await prisma.$disconnect();
  }
}

generateNews();
