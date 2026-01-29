/**
 * 🧹 行为明细清理定时任务
 * 每天 03:30 执行 scripts/cleanup-behavior.ts
 */

import fs from "fs";
import path from "path";
import cron from "node-cron";
import { exec } from "child_process";

const logDir = path.resolve("logs");
const logPath = path.join(logDir, "behavior-clean.log");

if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

function writeLog(message: string) {
  const time = new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });
  const line = `[${time}] ${message}\n`;
  fs.appendFileSync(logPath, line, "utf-8");
  console.log(line.trim());
}

console.log("✅ 行为清理定时任务已载入。");
writeLog("✅ 行为清理定时任务已载入。");

cron.schedule("30 3 * * *", () => {
  console.log("🧹 [Behavior Clean] start");
  writeLog("🧹 [Behavior Clean] start");

  exec("npm run behavior:cleanup", (error, stdout, stderr) => {
    if (error) {
      console.error("❌ 清理失败:", error);
      writeLog("❌ 清理失败: " + error.message);
      return;
    }
    if (stderr) {
      writeLog("⚠️ stderr: " + stderr);
    }
    writeLog("✅ 清理完成");
    if (stdout) writeLog(stdout.trim());
  });
});
