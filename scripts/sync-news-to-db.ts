/**
 * 📰 sync-news-to-db.ts
 * 将统一新闻数据同步到数据库
 */

import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// ===== 路径配置 =====
const unifiedNewsPath = path.resolve("logs/unified-news.json");
const logPath = path.resolve("logs/news-sync.log");

// ===== 日志记录 =====
function writeLog(message: string) {
  const time = new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });
  const line = `[${time}] ${message}\n`;
  fs.appendFileSync(logPath, line, "utf-8");
  console.log(line.trim());
}

// ===== 读取统一新闻数据 =====
function readUnifiedNews() {
  try {
    if (fs.existsSync(unifiedNewsPath)) {
      const content = fs.readFileSync(unifiedNewsPath, "utf-8");
      const newsData = JSON.parse(content);
      // 转换为数据库格式
      return newsData.map((item: any) => {
        // 解析日期，使用当前时间作为创建时间确保最新
        const itemDate = new Date(item.date);
        const now = new Date();

        return {
          title: item.title,
          category: "行业新闻",
          content: `<p>${item.desc || ""}</p>`,
          description: item.desc || "",
          keywords: "钢材,价格,市场",
          author: "系统自动",
          status: "published",
          date: itemDate,
          createdAt: now, // 使用当前时间确保排前面
          updatedAt: now,
        };
      });
    }
    return [];
  } catch (err) {
    writeLog(`❌ 读取统一新闻失败: ${err}`);
    return [];
  }
}

// ===== 同步到数据库 =====
async function syncNewsToDb() {
  writeLog("🚀 开始同步新闻到数据库...");

  const unifiedNews = readUnifiedNews();
  if (unifiedNews.length === 0) {
    writeLog("⚠️ 没有找到统一新闻数据");
    return;
  }

  try {
    // 获取数据库中已存在的新闻
    const existingNews = await prisma.news.findMany({
      select: { title: true, createdAt: true },
    });

    const existingTitles = new Set(existingNews.map((n) => n.title));
    const syncedCount = { inserted: 0, skipped: 0 };

    for (const newsItem of unifiedNews) {
      if (existingTitles.has(newsItem.title)) {
        syncedCount.skipped++;
        continue;
      }

      // 插入新新闻
      await prisma.news.create({
        data: newsItem,
      });

      syncedCount.inserted++;
    }

    writeLog(`✅ 同步完成：新增 ${syncedCount.inserted} 条，跳过 ${syncedCount.skipped} 条`);
  } catch (err) {
    writeLog(`❌ 同步到数据库失败: ${err}`);
  }
}

// ===== 主函数 =====
async function main() {
  try {
    await syncNewsToDb();
  } finally {
    await prisma.$disconnect();
  }
}

main();
