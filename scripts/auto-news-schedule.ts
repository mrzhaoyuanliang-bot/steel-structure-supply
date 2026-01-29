// scripts/auto-news-schedule.ts
import cron from "node-cron";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";

// 简单日志工具（写入 logs/news-cron.log）
const LOG_FILE = path.resolve(process.cwd(), "logs/news-cron.log");
function log(tag: string, msg: string) {
  const line = `[${new Date().toISOString().replace("T", " ").slice(0, 19)}] [${tag}] ${msg}\n`;
  fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
  fs.appendFileSync(LOG_FILE, line, "utf8");
  console.log(line.trim());
}

// 执行一次更新
function runOnce(tag: string) {
  try {
    log(tag, "▶️ 开始执行 npm run news:update");
    execSync("npm run news:update", { stdio: "inherit" });
    log(tag, "✅ 执行完成");
  } catch (e: any) {
    log(tag, `❌ 执行失败：${e?.message || e}`);
  }
}

// 启动提示
log("startup", "🕗 已启动新闻定时任务（每天 08:30，Asia/Shanghai）");

// 每天 08:30 触发（cron 表达式：分 时 日 月 星期）
cron.schedule("30 8 * * *", () => runOnce("cron-08:30"), {
  timezone: "Asia/Shanghai",
});

// 可选：启动时先跑一遍（注释掉则不跑）
// runOnce("startup");

console.log("News scheduler is running…");
export {};
