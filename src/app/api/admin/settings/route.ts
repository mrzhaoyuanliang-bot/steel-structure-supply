// src/app/api/admin/settings/route.ts

import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

import { uploadFileToOSS } from "@/utils/storage"; // ✅ 导入本地上传工具

const prisma = new PrismaClient();

function safeJsonParse<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function parseTextList(input: unknown): string[] {
  if (Array.isArray(input)) {
    return input
      .map((item) => String(item || "").trim())
      .filter(Boolean);
  }

  const raw = String(input || "").trim();
  if (!raw) return [];

  if (raw.startsWith("[")) {
    const parsed = safeJsonParse<unknown[]>(raw);
    if (parsed) return parseTextList(parsed);
  }

  return raw
    .split(/[\n,，、;；]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseUrlList(input: unknown): string[] {
  return parseTextList(input);
}

function normalizePhonesForSave(input: unknown) {
  const list = parseTextList(input);
  if (list.length <= 1) return list[0] || "";
  return JSON.stringify(list);
}

function normalizeQrUrlsForSave(urls: string[]) {
  if (urls.length <= 1) return urls[0] || null;
  return JSON.stringify(urls);
}

// --------------------------------------------------
// ✅ 替换旧的 saveFile：文件上传到本地存储的新逻辑
// --------------------------------------------------
async function saveFileToLocal(file: File | null, prefix: string) {
  if (!file || file.size === 0) return null;

  const bytes = Buffer.from(await file.arrayBuffer());

  // 设置本地目标目录为 'uploads/settings'
  // 文件名包含 prefix，避免同名文件冲突
  const localUrl = await uploadFileToOSS(bytes, `${prefix}-${file.name}`, "uploads/settings");

  return localUrl;
}

/**
 * 📘 获取网站设置（GET） (不变)
 */
export async function GET() {
  try {
    const settings = await prisma.sitesettings.findFirst({
      orderBy: { id: "desc" },
    });
    const latestBanner = await prisma.banner.findFirst({
      orderBy: { id: "desc" },
    });

    const companyName =
      settings && "company_name" in settings
        ? String((settings as { company_name?: string | null }).company_name || "")
        : "";

    return NextResponse.json({
      ok: true,
      data: {
        ...(settings || {}),
        company_name: companyName || settings?.site_name || "",
        banner_title: settings?.bannerTitle || "",
        banner_subtitle: settings?.bannerSubtitle || "",
        slogan: settings?.slogan || "",
        contact_phone: settings?.phone || "",
        contact_phone_list: parseTextList(settings?.phone),
        contact_wechat: settings?.email || "",
        about_us: settings?.seo_desc || "",
        banner_url: latestBanner?.image_url || null,
        wechat_qrcode_urls: parseUrlList(settings?.wechat_qrcode_url),
      },
    });
  } catch (error: unknown) {
    console.error("❌ [GET /api/admin/settings] 出错:", error);
    return NextResponse.json(
      { ok: false, error: getErrorMessage(error) || "数据库查询失败" },
      { status: 500 }
    );
  }
}
/**
 * 💾 保存网站设置（POST）
 */
export async function POST(req: Request) {
  try {
    const form = await req.formData();

    // 上传文件 (改用本地上传函数)
    const logo_url = await saveFileToLocal(form.get("logo") as File, "logo");
    const banner_url = await saveFileToLocal(form.get("banner") as File, "banner");
    const uploadedWechatQrUrls = (
      await Promise.all(
        form
          .getAll("wechat_qr")
          .filter((item): item is File => item instanceof File)
          .map((file) => saveFileToLocal(file, "wechat-qrcode"))
      )
    ).filter((item): item is string => Boolean(item));

    const logoRemove = String(form.get("logo_remove") || "") === "1";
    const bannerRemove = String(form.get("banner_remove") || "") === "1";
    const wechatRemove = String(form.get("wechat_qr_remove") || "") === "1";

    const site_name = String(
      form.get("company_name") || form.get("site_name") || "钢信通商贸有限公司"
    );
    const slogan = String(form.get("slogan") || "");
    const bannerTitle = String(form.get("banner_title") || "");
    const bannerSubtitle = String(form.get("banner_subtitle") || "");
    const phone = normalizePhonesForSave(form.get("contact_phone") || form.get("phone") || "");
    const wechatId = String(
      form.get("contact_wechat") || form.get("wechat_id") || form.get("email") || ""
    );
    const about_us = String(form.get("about_us") || form.get("seo_desc") || "");

    // ✅ 更新或创建 SiteSettings
    const existing = await prisma.sitesettings.findFirst();
    const existingWechatQrUrls = parseUrlList(existing?.wechat_qrcode_url);
    const retainedWechatQrUrls = parseUrlList(form.getAll("existing_wechat_qr"));
    const nextWechatQrUrls = wechatRemove
      ? uploadedWechatQrUrls
      : [...retainedWechatQrUrls, ...uploadedWechatQrUrls].filter(
          (item, index, list) => item && list.indexOf(item) === index
        );
    const fallbackWechatQrUrls =
      nextWechatQrUrls.length > 0 ? nextWechatQrUrls : wechatRemove ? [] : existingWechatQrUrls;
    const wechat_qrcode_url = normalizeQrUrlsForSave(fallbackWechatQrUrls);

    if (existing) {
      await prisma.sitesettings.update({
        where: { id: existing.id },
        data: {
          site_name,
          bannerTitle: bannerTitle || null,
          bannerSubtitle: bannerSubtitle || null,
          slogan,
          phone,
          email: wechatId,
          seo_desc: about_us,
          logo_url: logo_url || (logoRemove ? null : existing.logo_url),
          wechat_qrcode_url,
        },
      });
    } else {
      await prisma.sitesettings.create({
        data: {
          site_name,
          bannerTitle: bannerTitle || null,
          bannerSubtitle: bannerSubtitle || null,
          slogan,
          phone,
          email: wechatId,
          seo_desc: about_us,
          logo_url: logoRemove ? null : logo_url,
          wechat_qrcode_url,
        },
      });
    }

    // ✅ 同步写入 Banner 表 (不变)
    if (banner_url) {
      await prisma.banner.create({
        data: {
          title: `${site_name} 首页 Banner`,
          image_url: banner_url,
          link_url: "",
          order: 0,
        },
      });
    } else if (bannerRemove) {
      await prisma.banner.create({
        data: {
          title: `${site_name} 默认 Banner`,
          image_url: null,
          link_url: "",
          order: 0,
        },
      });
    }

    return NextResponse.json({
      ok: true,
      msg: "✅ 网站设置已保存成功，并更新 Banner 图",
    });
  } catch (error: unknown) {
    console.error("❌ [POST /api/admin/settings] 出错:", error);
    return NextResponse.json(
      { ok: false, error: getErrorMessage(error) || "保存失败" },
      { status: 500 }
    );
  }
}

function getErrorMessage(error: unknown): string | null {
  if (!error) return null;
  if (error instanceof Error) return error.message || null;
  if (typeof error === "string") return error;
  return null;
}
