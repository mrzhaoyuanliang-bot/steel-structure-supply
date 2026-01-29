// src/lib/site.ts
import { getDB } from "@/lib/db";

export async function getSiteSettings() {
  try {
    const db = await getDB();
    const [rows] = (await db.query("SELECT * FROM site_settings LIMIT 1")) as any[];
    return rows?.[0] || null;
  } catch (error) {
    console.error("❌ 获取站点设置失败：", error);
    return null;
  }
}
