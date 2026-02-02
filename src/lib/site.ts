// src/lib/site.ts
import { getDB } from "@/lib/db";

type QueryResult = [unknown[], unknown];

type SiteSettingsRow = {
  id?: number;
  site_name?: string | null;
  company_name?: string | null;
  slogan?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  logo_url?: string | null;
  seo_title?: string | null;
  seo_desc?: string | null;
  seo_keywords?: string | null;
} & Record<string, unknown>;

export async function getSiteSettings(): Promise<SiteSettingsRow | null> {
  try {
    const db = await getDB();
    const [rows] = (await db.query("SELECT * FROM site_settings LIMIT 1")) as QueryResult;
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const row = rows[0];
    return row && typeof row === "object" ? (row as SiteSettingsRow) : null;
  } catch (error) {
    console.error("❌ 获取站点设置失败：", error);
    return null;
  }
}
