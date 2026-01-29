/**
 * 🧠 后端 SEO 自动更新调度器
 * 每天 9:00 执行 auto-seo-update.ts
 */

import fs from "fs";
import path from "path";
import cron from "node-cron";
import { exec } from "child_process";

const logDir = path.resolve("logs");
const logPath = path.join(logDir, "seo-log.txt");

if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

function writeLog(msg: string) {
  const time = new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });
  const line = `[${time}] ${msg}\n`;
  fs.appendFileSync(logPath, line, "utf-8");
  console.log(line.trim());
}

// 每天 9:00 执行更新任务
cron.schedule("0 9 * * *", () => {
  writeLog("🚀 [SEO Schedule] 开始执行自动SEO更新任务...");
  const command = "npm run seo:auto";
  // 确保命令是有效字符串，避免 NaN 错误
  if (!command || typeof command !== "string") {
    writeLog("⚠️ 无效的命令，跳过执行");
    return;
  }
  exec(command, (error, stdout, stderr) => {
    if (error) {
      writeLog("❌ 自动更新失败: " + (error as Error).message);
    } else {
      writeLog("✅ 自动更新成功！");
    }
  });
});

writeLog("✅ SEO 自动任务调度器已启动。");
