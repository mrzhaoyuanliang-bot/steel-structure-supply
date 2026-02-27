/**
 * 📰 merge-news.ts
 * 自动合并 SEO 日志、爬取数据与手动新闻
 * 输出统一结构：title / date / desc
 */

import fs from "fs";
import path from "path";

const logDir = path.join(process.cwd(), "logs");
const outputFile = path.join(logDir, "unified-news.json");

// ===== 各数据源路径 =====
const seoLogPath = path.join(logDir, "seo-log.json");
const autoNewsPath = path.join(logDir, "news-auto.log");
const cronNewsPath = path.join(logDir, "news-cron.log");
const manualNewsPath = path.join(process.cwd(), "src/data/news.ts");

// ===== 尝试读取 JSON / LOG 文件 =====
function safeReadJSON(filePath: string) {
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`⚠️ 无法读取 ${filePath}`);
    return [];
  }
}

// ===== 通用字段映射 =====
function normalize(item: any) {
  return {
    title: item.title || item.latestNewsTitle || "未命名新闻",
    date: item.date || item.time || new Date().toISOString().split("T")[0],
    desc: item.desc || item.priceSummary || "",
  };
}

// ===== 合并逻辑 =====
function mergeNews() {
  console.log("📰 开始合并新闻...");

  const seoNews = safeReadJSON(seoLogPath);
  const autoNews = safeReadJSON(autoNewsPath);
  const cronNews = safeReadJSON(cronNewsPath);

  // 处理手动新闻（可选）
  let manualNews: any[] = [];
  if (fs.existsSync(manualNewsPath)) {
    try {
      const content = fs.readFileSync(manualNewsPath, "utf-8");
      const match = content.match(/\[([\s\S]*)\]/);
      if (match) manualNews = eval(match[0]);
    } catch (err) {
      console.warn("⚠️ 未能读取手动新闻 src/data/news.ts");
    }
  } else {
    console.log("⚠️ 未找到手动新闻文件 src/data/news.ts");
  }

  // 字段标准化 + 合并
  const merged = [...manualNews, ...autoNews, ...cronNews, ...seoNews]
    .map(normalize)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // 输出 JSON 文件
  fs.writeFileSync(outputFile, JSON.stringify(merged, null, 2), "utf-8");
  console.log(`✅ 已合并新闻 ${merged.length} 条，输出至 ${outputFile}`);
}

// ===== 运行主函数 =====
mergeNews();
