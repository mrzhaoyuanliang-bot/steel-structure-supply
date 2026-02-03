// src/app/api/contact/submit/route.ts
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";
import { getUploadsRoot } from "@/utils/storage";
import crypto from "crypto";

const prisma = new PrismaClient();

export const runtime = "nodejs";

const accessKeyId = process.env.ALIYUN_ACCESS_KEY!;
const accessKeySecret = process.env.ALIYUN_ACCESS_SECRET!;
const signName = process.env.ALIYUN_SMS_SIGN!;
const templateCode = process.env.ALIYUN_SMS_TEMPLATE_ADMIN!;
const adminPhone = process.env.ADMIN_PHONE!;

// 阿里云签名函数
function signString(stringToSign: string, secret: string) {
  return crypto
    .createHmac("sha1", secret + "&")
    .update(stringToSign)
    .digest("base64");
}

function aliEncode(str: string) {
  return encodeURIComponent(str)
    .replace(/\!/g, "%21")
    .replace(/\'/g, "%27")
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29")
    .replace(/\*/g, "%2A");
}

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const phone = form.get("phone")?.toString().trim() || "";
    const message = form.get("content")?.toString().trim() || "";
    const image = form.get("image") as File | null;

    if (!phone) {
      return NextResponse.json({ ok: false, msg: "请输入手机号" });
    }

    let imageUrl: string | null = null;

    // 保存图片
    if (image) {
      const bytes = Buffer.from(await image.arrayBuffer());
      const uploadDir = path.join(getUploadsRoot(), "contact");
      if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

      const filename = `${Date.now()}-${image.name}`;
      const filepath = path.join(uploadDir, filename);
      fs.writeFileSync(filepath, bytes);
      imageUrl = `/uploads/contact/${filename}`;
    }

    // 写数据库
    await prisma.contactRequest.create({
      data: {
        phone,
        message,
        imageUrl,
      },
    });

    /* ------------------------ 
       发送短信通知管理员
    ------------------------ */
    const params: Record<string, string> = {
      Format: "JSON",
      Version: "2017-05-25",
      AccessKeyId: accessKeyId,
      SignatureMethod: "HMAC-SHA1",
      Timestamp: new Date().toISOString(),
      SignatureVersion: "1.0",
      SignatureNonce: crypto.randomUUID(),

      Action: "SendSms",
      RegionId: "cn-hangzhou",
      PhoneNumbers: adminPhone,
      SignName: signName,
      TemplateCode: templateCode,
      TemplateParam: JSON.stringify({
        phone,
        content: message.slice(0, 20) || "新查价请求",
      }),
    };

    const sorted = Object.keys(params)
      .sort()
      .map((key) => `${aliEncode(key)}=${aliEncode(params[key])}`)
      .join("&");

    const stringToSign = `POST&${aliEncode("/")}&${aliEncode(sorted)}`;
    const signature = signString(stringToSign, accessKeySecret);
    const finalBody = `Signature=${aliEncode(signature)}&${sorted}`;

    const smsRes = await fetch("https://dysmsapi.aliyuncs.com/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: finalBody,
    });

    const smsJson = await smsRes.json();
    console.log("📨 管理员短信返回：", smsJson);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("❌ 提交失败：", err);
    return NextResponse.json({ ok: false, msg: "提交失败" });
  }
}
