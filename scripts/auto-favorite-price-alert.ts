// scripts/auto-favorite-price-alert.ts
import "dotenv/config";
import fs from "fs";
import path from "path";

const LOG_PATH = path.resolve("logs/favorite-price-alert.log");

function log(line: string) {
  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  fs.appendFileSync(LOG_PATH, line + "\n");
}

export async function runOnce() {
  const line = "收藏价格短信推送已关闭，未执行发送";
  log(`[${new Date().toISOString()}] disabled ${line}`);
  console.log(`ℹ️ ${line}`);
}

console.log("ℹ️ 收藏价格短信定时任务已关闭。");

if (process.argv.includes("--run-once")) {
  void runOnce().then(() => process.exit(0));
}
