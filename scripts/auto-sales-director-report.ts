/**
 * 🧾 销售总监日报（不发邮件，仅写日志）
 * 每天 09:30 执行 /api/admin/sales-director/summary 并写入 logs/sales-director-daily.log
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import cron from "node-cron";
import { callQwen } from "../src/lib/qwen";

const logDir = path.resolve("logs");
const logPath = path.join(logDir, "sales-director-daily.log");

if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

function writeLog(message: string) {
  const time = new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });
  const line = `[${time}] ${message}\n`;
  fs.appendFileSync(logPath, line, "utf-8");
  console.log(line.trim());
}

async function runOnce(tag = "manual") {
  try {
    const url = "http://127.0.0.1:3000/api/admin/sales-director/summary";
    const headers: Record<string, string> = {};
    if (process.env.CRON_SECRET) {
      headers["x-cron-secret"] = process.env.CRON_SECRET;
    } else {
      writeLog("⚠️ 未配置 CRON_SECRET，可能无法通过权限校验");
    }

    const res = await fetch(url, { cache: "no-store", headers });
    const json = await res.json().catch(() => ({}));

    if (!json?.ok) {
      writeLog(`❌ [${tag}] 请求失败：${json?.error || json?.msg || "unknown"}`);
      return;
    }

    const d = json.data;
    const line = `✅ [${tag}] 今日访问:${d.today.views} 收藏:${d.today.favorites} 咨询:${d.today.calls + d.today.wechats} 线索:${d.leads.todayNew} 待处理:${d.leads.pending} 价格更新:${d.price.updatesToday} 价格异常:${d.anomalies.priceStale ? "是" : "否"}`;
    writeLog(line);

    if (process.env.QWEN_API_KEY && process.env.QWEN_BASE_URL) {
      try {
        const prompt = `你是钢材行业销售总监，请根据数据给出3-5条简短可执行建议（中文）：\n- 今日访问:${d.today.views}\n- 今日收藏:${d.today.favorites}\n- 今日咨询:${d.today.calls + d.today.wechats}\n- 今日新增线索:${d.leads.todayNew}\n- 待处理线索:${d.leads.pending}\n- 今日价格更新:${d.price.updatesToday}\n- 价格24h未更新:${d.anomalies.priceStale ? "是" : "否"}`;
        const aiText = await callQwen({ prompt });
        writeLog(`🤖 AI 建议: ${String(aiText || "").replace(/\s+/g, " ")}`);
      } catch (e: any) {
        writeLog(`⚠️ AI 生成失败: ${e?.message || e}`);
      }
    } else {
      writeLog("⚠️ 未配置 QWEN_API_KEY/QWEN_BASE_URL，跳过 AI 建议");
    }
  } catch (e: any) {
    writeLog(`❌ [${tag}] 运行失败：${e?.message || e}`);
  }
}

console.log("✅ 销售总监日报定时任务已载入。");
writeLog("✅ 销售总监日报定时任务已载入。");

cron.schedule("30 9 * * *", () => {
  runOnce("cron-09:30");
});

if (process.argv.includes("--run-once")) {
  runOnce("run-once");
}
