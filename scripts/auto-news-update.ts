/**
 * 📰 自动爬取我的钢铁网钢坯价格（HTML版）+ 自动生成新闻 + 自动更新SEO
 */

import fs from "fs";
import path from "path";
import axios from "axios";
import * as cheerio from "cheerio";
import { PrismaClient } from "@prisma/client";

// ===== 基础路径 =====
const logPath = path.resolve("logs/news-auto.log");
const priceCache = path.resolve("logs/last-price.json");
const seoPath = path.resolve("public/app/seo-meta.json"); // ✅ 新增SEO文件路径
const prisma = new PrismaClient();

const now = new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });
const today = new Date().toISOString().split("T")[0];

// ===== 从 Mysteel 页面爬取最新钢坯快讯 =====
async function fetchMysteelNews(): Promise<string> {
  const url = "https://gangpi.mysteel.com/";
  try {
    const { data } = await axios.get(url, {
      timeout: 15000,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
        Referer: "https://gangpi.mysteel.com/",
      },
    });

    const $ = cheerio.load(data);
    const candidates: string[] = [];
    $("body")
      .find("li,div,p,span")
      .each((_, el) => {
        const text = $(el).text().trim();
        if (text.includes("钢坯") && text.includes("元/吨")) {
          candidates.push(text);
        }
      });

    if (candidates.length === 0) {
      console.warn("⚠️ 未找到钢坯快讯文本");
      return "";
    }

    const latest = candidates[0].replace(/\s+/g, " ");
    console.log("✅ Mysteel 抓取成功：", latest.slice(0, 60) + "...");
    return latest;
  } catch (err) {
    console.error("❌ Mysteel 爬取失败：", err);
    return "";
  }
}

// ===== 保存与读取上次价格 =====
function saveLastPrice(price: number) {
  fs.writeFileSync(priceCache, JSON.stringify({ price }, null, 2));
}
function getLastPrice(): number | null {
  if (!fs.existsSync(priceCache)) return null;
  try {
    const data = JSON.parse(fs.readFileSync(priceCache, "utf-8"));
    return data.price;
  } catch {
    return null;
  }
}

// ===== 主逻辑 =====
(async () => {
  try {
    console.log(`[${now}] ▶️ 正在抓取我的钢铁网钢坯价格...`);

    const rawText = await fetchMysteelNews();

  let summary = "未能获取钢坯价格信息。";
  let price = 0;
  let change = "";
  let trend = "";

  if (rawText) {
    const priceMatch = rawText.match(/(\d{3,4})\s*元/);
    price = priceMatch ? parseInt(priceMatch[1]) : 0;

    const lastPrice = getLastPrice();
    if (price && lastPrice) {
      const diff = price - lastPrice;
      if (diff > 0) {
        change = `上涨 ${diff} 元`;
        trend = "市场偏强运行，成交略有改善。";
      } else if (diff < 0) {
        change = `下跌 ${Math.abs(diff)} 元`;
        trend = "市场观望氛围较浓，成交略显疲软。";
      } else {
        change = "持稳";
        trend = "市场运行平稳，价格波动有限。";
      }
    } else {
      change = "波动不大";
      trend = "整体保持稳定。";
    }

    summary = `截至 ${now}，唐山钢坯价格 ${price} 元/吨，较昨日${change}，${trend}`;
    saveLastPrice(price);
  }

  // 写入新闻（数据库）
  const title = `钢铁市场日报 ${today}`;
  const dateStart = new Date(`${today}T00:00:00+08:00`);
  const dateEnd = new Date(`${today}T23:59:59+08:00`);

  const existed = await prisma.news.findFirst({
    where: { title, date: { gte: dateStart, lte: dateEnd } },
    select: { id: true },
  });

  if (existed) {
    await prisma.news.update({
      where: { id: existed.id },
      data: {
        content: summary,
        description: summary,
        keywords: "钢坯,价格,日报,钢铁行情",
      },
    });
  } else {
    await prisma.news.create({
      data: {
        title,
        category: "行业新闻",
        content: summary,
        description: summary,
        keywords: "钢坯,价格,日报,钢铁行情",
        author: "钢信通AI",
        status: "published",
        date: dateStart,
      },
    });
  }
  fs.appendFileSync(logPath, `[${now}] ✅ 自动新闻更新：${summary}\n`);

  console.log("✅ 自动新闻更新完成！");
  console.log(summary);

  // ===== 自动更新SEO（新增部分）=====
  try {
    let seo = {};
    if (fs.existsSync(seoPath)) {
      seo = JSON.parse(fs.readFileSync(seoPath, "utf-8"));
    }

    const seoData = {
      ...(seo as object),
      home: {
        title:
          "天津钢信通商贸有限公司 | 静海大邱庄钢材行情报价_厂家现货_方管_镀锌管_角钢_槽钢_带钢",
        description: `天津钢信通商贸有限公司位于静海大邱庄，主营方管、镀锌管、角钢、槽钢、带钢等钢材产品。${summary}`,
        keywords: [
          "天津钢材",
          "静海钢材",
          "大邱庄钢材",
          "钢材厂家",
          "钢材现货",
          "钢材报价",
          "钢坯价格",
          "行情",
          "报价",
          "厂家",
          "现货",
        ],
        lastPrice: price,
        lastUpdate: now,
      },
    };

    fs.mkdirSync(path.dirname(seoPath), { recursive: true });
    fs.writeFileSync(seoPath, JSON.stringify(seoData, null, 2));
    fs.appendFileSync(logPath, `[${now}] ✅ 已同步SEO描述更新。\n`);
    console.log("✅ 已自动更新 SEO 元信息。");
    } catch (err) {
      console.error("❌ 更新 SEO 信息失败：", err);
      fs.appendFileSync(logPath, `[${now}] ❌ 更新 SEO 信息失败。\n`);
    }
  } finally {
    await prisma.$disconnect();
  }
})();
