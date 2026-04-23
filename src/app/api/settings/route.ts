import { NextResponse } from "next/server";
import { getDB } from "@/lib/db";
import fs from "fs";
import path from "path";
import { getUploadsRoot } from "@/utils/storage";

/**
 * ✅ 保存网站设置（上传 Logo / Banner / 基本信息）
 * POST: 更新或创建 SiteSettings
 * GET: 读取最新配置
 */

export async function POST(req: Request) {
  try {
    const db = await getDB();
    const formData = await req.formData();

    // 文件对象
    const logoValue = formData.get("logo");
    const logo = logoValue instanceof File ? logoValue : null;
    const bannerValue = formData.get("banner");
    const banner = bannerValue instanceof File ? bannerValue : null;

    // 上传目录
    const uploadDir = path.join(getUploadsRoot(), "site");
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

    let logo_url: string | null = null;
    let banner_url: string | null = null;

    // ✅ Logo 文件处理
    if (logo) {
      const ext = path.extname(logo.name || "").toLowerCase() || ".png";
      const allowedExt = [".png", ".jpg", ".jpeg", ".webp"];
      if (!allowedExt.includes(ext)) {
        return NextResponse.json({ message: `❌ 不支持的文件格式：${ext}` }, { status: 400 });
      }

      const logoName = `logo_${Date.now()}${ext}`;
      const logoPath = path.join(uploadDir, logoName);
      const arrayBuffer = await logo.arrayBuffer();
      fs.writeFileSync(logoPath, Buffer.from(arrayBuffer));
      logo_url = `/uploads/site/${logoName}`;
    }

    // ✅ Banner 文件处理
    if (banner) {
      const ext = path.extname(banner.name || "").toLowerCase() || ".jpg";
      const allowedExt = [".png", ".jpg", ".jpeg", ".webp"];
      if (!allowedExt.includes(ext)) {
        return NextResponse.json({ message: `❌ 不支持的文件格式：${ext}` }, { status: 400 });
      }

      const bannerName = `banner_${Date.now()}${ext}`;
      const bannerPath = path.join(uploadDir, bannerName);
      const arrayBuffer = await banner.arrayBuffer();
      fs.writeFileSync(bannerPath, Buffer.from(arrayBuffer));
      banner_url = `/uploads/site/${bannerName}`;
    }

    // ✅ 文字内容
    const companyValue = formData.get("company_name");
    const sloganValue = formData.get("slogan");
    const phoneValue = formData.get("contact_phone");
    const emailValue = formData.get("contact_wechat");
    const aboutValue = formData.get("about_us");

    const site_name = typeof companyValue === "string" ? companyValue : "";
    const seo_title = typeof sloganValue === "string" ? sloganValue : "";
    const phone = typeof phoneValue === "string" ? phoneValue : "";
    const email = typeof emailValue === "string" ? emailValue : "";
    const seo_desc = typeof aboutValue === "string" ? aboutValue : "";
    // ✅ 检查数据库中是否已有记录
    const result = (await db.query("SELECT id FROM SiteSettings LIMIT 1")) as unknown;
    const rows = Array.isArray(result) ? result[0] : null;

    if (Array.isArray(rows) && rows.length > 0) {
      const id =
        typeof (rows[0] as Record<string, unknown>).id === "number"
          ? (rows[0] as Record<string, unknown>).id
          : Number((rows[0] as Record<string, unknown>).id);
      await db.query(
        `UPDATE SiteSettings 
   SET site_name=?, seo_title=?, phone=?, email=?, seo_desc=?,
       logo_url=COALESCE(?, logo_url),
       banner_url=COALESCE(?, banner_url),
       updated_at=NOW()
   WHERE id=?`,
        [site_name, seo_title, phone, email, seo_desc, logo_url, banner_url, id]
      );
    } else {
      await db.query(
        `INSERT INTO SiteSettings 
   (site_name, seo_title, phone, email, seo_desc, logo_url, banner_url)
   VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [site_name, seo_title, phone, email, seo_desc, logo_url, banner_url]
      );
    }

    await db.end();

    return NextResponse.json({ message: "✅ 网站设置更新成功" });
  } catch (error: unknown) {
    console.error("❌ 更新失败:", error);
    return NextResponse.json(
      { message: "❌ 更新失败", error: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}

// ✅ 读取网站设置（供前端显示）
export async function GET() {
  try {
    const db = await getDB();
    const result = (await db.query(
      "SELECT * FROM SiteSettings ORDER BY id DESC LIMIT 1"
    )) as unknown;
    const rows = Array.isArray(result) ? result[0] : null;
    await db.end();

    return NextResponse.json(Array.isArray(rows) ? rows[0] || {} : {});
  } catch (error) {
    console.error("❌ 获取 SiteSettings 出错：", error);
    return NextResponse.json({ error: "获取失败" }, { status: 500 });
  }
}
