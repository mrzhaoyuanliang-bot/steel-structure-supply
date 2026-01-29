// scripts/auto-favorite-price-alert.ts
import "dotenv/config";
import fs from "fs";
import path from "path";
import cron from "node-cron";
import { runFavoritePriceAlert } from "../src/lib/sales/favoritePriceAlert";

const LOG_PATH = path.resolve("logs/favorite-price-alert.log");

function log(line: string) {
  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  fs.appendFileSync(LOG_PATH, line + "\n");
}

export async function runOnce() {
  try {
    const result = await runFavoritePriceAlert();
    const logDetail = process.env.FAVORITE_PRICE_ALERT_LOG_DETAIL === "1";
    const phones = (result as { phones?: string[] })?.phones?.join(",") || "-";
    const receipts = JSON.stringify((result as { receipts?: unknown })?.receipts ?? [], null, 0);
    const baseLog = `✅ sent=${result.sent} total=${result.total}`;
    const detailLog = ` phones=${phones} receipts=${receipts}`;
    log(`[${new Date().toISOString()}] ${baseLog}${logDetail ? detailLog : ""}`);
    console.log(`✅ 收藏价格短信完成：${baseLog}${logDetail ? detailLog : ""}`);
  } catch (err: any) {
    log(`[${new Date().toISOString()}] ❌ error=${err?.message || String(err)}`);
    console.error("❌ 收藏价格短信失败：", err?.message || String(err));
  }
}

// 每天 10:00 触发
cron.schedule("0 10 * * *", () => {
  void runOnce();
});

console.log("✅ 收藏价格短信定时任务已载入。");

if (process.argv.includes("--run-once")) {
  void runOnce().then(() => process.exit(0));
}
