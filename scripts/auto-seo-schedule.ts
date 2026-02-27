/**
 * 🚀 自动 SEO 定时任务调度器
 * 每天 9:00 执行 /scripts/auto-seo-update.ts
 * 用于更新 SEO 元数据并写入日志
 */

import fs from "fs";
import path from "path";
import cron from "node-cron";
import { exec } from "child_process";

// ===== 路径配置 =====
const logDir = path.resolve("logs");
const logPath = path.join(logDir, "seo-log.txt");

// 初始化日志文件夹
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
  console.log("📁 已创建日志目录:", logDir);
}

// ===== 写入日志函数 =====
function writeLog(message: string) {
  const time = new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });
  const line = `[${time}] ${message}\n`;
  fs.appendFileSync(logPath, line, "utf-8");
  console.log(line.trim());
}

// ===== 启动时提示 =====
console.log("✅ SEO 自动更新模块已载入。");
writeLog("✅ SEO 自动更新模块已载入。");

// ===== 定时任务 =====
cron.schedule("0 9 * * *", () => {
  console.log("🚀 [SEO Schedule] 正在执行每日自动更新任务...");
  writeLog("🚀 [SEO Schedule] 正在执行每日自动更新任务...");

  exec("npm run seo:auto", (error, stdout, stderr) => {
    if (error) {
      console.error("❌ 自动更新失败:", error);
      writeLog("❌ 自动更新失败: " + error.message);
      return;
    }
    console.log("✅ 自动更新执行成功。");
    writeLog("✅ 自动更新执行成功。");
  });
});
