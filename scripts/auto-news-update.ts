// scripts/auto-news-update.ts
/**
 * 新闻自动更新（新闻篮子版）
 * - 不再抓取“我的钢铁钢坯”
 * - 直接使用 news_price_basket + 行情快照 自动生成/更新当日新闻
 */

import fs from "fs";
import path from "path";
import { publishNewsFromBasket } from "../src/lib/newsBasketAutoNews";

const logPath = path.resolve("logs/news-auto.log");

function appendLog(line: string) {
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  fs.appendFileSync(logPath, `${line}\n`, "utf8");
}

(async () => {
  const now = new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
  try {
    appendLog(`[${now}] ▶️ 开始执行新闻篮子自动发布`);
    const out = await publishNewsFromBasket({ trigger: "cron_news_update" });
    appendLog(
      `[${now}] ✅ 自动发布完成 action=${out.action} published=${out.published.length} firstNewsId=${out.newsId || "-"} firstTitle=${out.title} items=${out.items.length}`
    );
    console.log(`✅ 新闻篮子自动发布完成，共 ${out.published.length} 条`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    appendLog(`[${now}] ❌ 自动发布失败 ${msg}`);
    console.error("❌ 新闻篮子自动发布失败:", msg);
    process.exitCode = 1;
  }
})();
