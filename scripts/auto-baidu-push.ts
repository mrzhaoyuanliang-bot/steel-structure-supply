#!/usr/bin/env npx tsx
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import cron from "node-cron";
import { exec } from "node:child_process";

const logDir = path.resolve("logs");
const logPath = path.join(logDir, "baidu-push.log");
const cronExpr = process.env.BAIDU_PUSH_CRON ?? "0 9 * * *";

if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

function writeLog(message: string) {
  const time = new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });
  const line = `[${time}] ${message}\n`;
  fs.appendFileSync(logPath, line, "utf8");
  console.log(line.trim());
}

console.log("Baidu push schedule loaded.");
writeLog(`Baidu push schedule loaded. cron=${cronExpr}`);

cron.schedule(
  cronExpr,
  () => {
    writeLog("Start push: npm run baidu:push");
    exec("npm run baidu:push", (error, stdout, stderr) => {
      if (error) {
        writeLog(`Push failed: ${error.message}`);
      }
      if (stdout?.trim()) {
        writeLog(`stdout:\n${stdout.trim()}`);
      }
      if (stderr?.trim()) {
        writeLog(`stderr:\n${stderr.trim()}`);
      }
      if (!error) {
        writeLog("Push done.");
      }
    });
  },
  {
    timezone: "Asia/Shanghai",
  },
);
