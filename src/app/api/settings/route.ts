import { NextResponse } from "next/server";
import { getDB } from "@/lib/db";
import fs from "fs";
import path from "path";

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
    const logo = formData.get("logo") as File | null;
    const banner = formData.get("banner") as File | null;

    // 上传目录
    const uploadDir = path.join(process.cwd(), "public", "uploads", "site");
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
    const site_name = formData.get("company_name")?.toString() || "";
    const seo_title = formData.get("slogan")?.toString() || "";
    const phone = formData.get("contact_phone")?.toString() || "";
    const email = formData.get("contact_wechat")?.toString() || "";
    const seo_desc = formData.get("about_us")?.toString() || "";
    // ✅ 检查数据库中是否已有记录
    const [rows]: any = await db.query("SELECT id FROM SiteSettings LIMIT 1");

    if (rows.length > 0) {
      const id = rows[0].id;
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
  } catch (error: any) {
    console.error("❌ 更新失败:", error);
    return NextResponse.json(
      { message: "❌ 更新失败", error: (error as Error).message },
      { status: 500 }
    );
  }
}

// ✅ 读取网站设置（供前端显示）
export async function GET() {
  try {
    const db = await getDB();
    const [rows]: any = await db.query("SELECT * FROM SiteSettings ORDER BY id DESC LIMIT 1");
    await db.end();

    return NextResponse.json(rows[0] || {});
  } catch (error) {
    console.error("❌ 获取 SiteSettings 出错：", error);
    return NextResponse.json({ error: "获取失败" }, { status: 500 });
  }
}
