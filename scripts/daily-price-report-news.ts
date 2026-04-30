#!/usr/bin/env npx tsx
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { generateDailyPriceReports } from "../src/lib/daily-price-reports";

const logPath = path.resolve("logs/daily-price-report-news.log");

function writeLog(message: string) {
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  const time = new Date().toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour12: false,
  });
  const line = `[${time}] ${message}`;
  fs.appendFileSync(logPath, `${line}\n`, "utf8");
  console.log(line);
}

async function main() {
  const dateArg = process.argv.find((arg) => arg.startsWith("--date="));
  const date = dateArg ? dateArg.replace("--date=", "") : undefined;

  writeLog(`开始生成每日价格表新闻${date ? ` date=${date}` : ""}`);
  const result = await generateDailyPriceReports({ date });

  if (!result.published.length) {
    writeLog(`未生成日报，可能是当前价格源无可用报价 date=${result.dateKey}`);
    return;
  }

  for (const item of result.published) {
    writeLog(
      `已生成/更新：reportId=${item.reportId} newsId=${item.newsId} slug=${item.slug} title=${item.title}`
    );
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  writeLog(`生成每日价格表新闻失败：${message}`);
  process.exitCode = 1;
});
