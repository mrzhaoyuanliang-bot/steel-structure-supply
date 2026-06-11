// src/app/api/auth/send-code/route.ts
import { NextResponse } from "next/server";
import crypto from "crypto";
import { codeStore } from "@/lib/codeStore";

export const runtime = "nodejs";

// 环境变量
const accessKeyId = process.env.ALIYUN_ACCESS_KEY!;
const accessKeySecret = process.env.ALIYUN_ACCESS_SECRET!;
const signName = process.env.ALIYUN_SMS_SIGN!;
const templateCode = process.env.ALIYUN_SMS_TEMPLATE!;

// 生成随机验证码
function generateCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function normalizePhone(phone: unknown) {
  return String(phone || "").replace(/[^\d]/g, "");
}

function isValidCnPhone(phone: string) {
  return /^1\d{10}$/.test(phone);
}

// 阿里云 HMAC-SHA1 签名
function signString(stringToSign: string, secret: string) {
  return crypto
    .createHmac("sha1", secret + "&")
    .update(stringToSign)
    .digest("base64");
}

// urlencode（阿里云规范）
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
    const { phone: rawPhone } = await req.json();
    const phone = normalizePhone(rawPhone);
    if (!phone) {
      return NextResponse.json({ ok: false, msg: "手机号不能为空" }, { status: 400 });
    }
    if (!isValidCnPhone(phone)) {
      return NextResponse.json({ ok: false, msg: "手机号格式不正确" }, { status: 400 });
    }
    if (!accessKeyId || !accessKeySecret || !signName || !templateCode) {
      return NextResponse.json({ ok: false, msg: "短信服务未配置" }, { status: 500 });
    }

    const sendState = codeStore.canSend(phone);
    if (!sendState.ok) {
      return NextResponse.json(
        { ok: false, msg: `验证码发送太频繁，请 ${sendState.retryAfter} 秒后再试` },
        { status: 429 }
      );
    }

    const code = generateCode();

    // 公共参数
    const params: Record<string, string> = {
      Format: "JSON",
      Version: "2017-05-25",
      AccessKeyId: accessKeyId,
      SignatureMethod: "HMAC-SHA1",
      Timestamp: new Date().toISOString(),
      SignatureVersion: "1.0",
      SignatureNonce: crypto.randomUUID(),

      // 业务参数
      Action: "SendSms",
      RegionId: "cn-hangzhou",
      PhoneNumbers: phone,
      SignName: signName,
      TemplateCode: templateCode,
      TemplateParam: JSON.stringify({ code }),
    };

    // 参数排序（阿里云必须按键名排序）
    const sortedQuery = Object.keys(params)
      .sort()
      .map((key) => `${aliEncode(key)}=${aliEncode(params[key])}`)
      .join("&");

    // 用于签名的待加密字符串
    const stringToSign = `POST&${aliEncode("/")}&${aliEncode(sortedQuery)}`;

    // 生成签名
    const signature = signString(stringToSign, accessKeySecret);

    // POST 最终 Body
    const finalBody = `Signature=${aliEncode(signature)}&${sortedQuery}`;

    // 发起请求
    const response = await fetch("https://dysmsapi.aliyuncs.com/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: finalBody,
    });

    const result = await response.json();

    // ⭐⭐⭐ 日志写这里 —— 你要看的阿里云返回在这里 ⭐⭐⭐
    console.log("📨 阿里云短信返回：", result);

    // 阿里云标准成功码：OK
    if (result.Code !== "OK") {
      return NextResponse.json({
        ok: false,
        msg: "短信发送失败",
        detail: result,
      });
    }

    codeStore.set(phone, code);

    return NextResponse.json({ ok: true, msg: "验证码已发送" });
  } catch (err) {
    console.error("❌ 短信发送异常：", err);
    return NextResponse.json({ ok: false, msg: "服务器错误" });
  }
}
