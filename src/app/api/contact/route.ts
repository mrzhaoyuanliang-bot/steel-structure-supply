import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";
import { getUploadsRoot } from "@/utils/storage";

const prisma = new PrismaClient();
export const runtime = "nodejs";

// 确保目录存在
const uploadDir = path.join(getUploadsRoot(), "contact");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const phone = form.get("phone") as string;
    const message = form.get("message") as string;
    const file = form.get("image") as File | null;

    if (!phone) {
      return NextResponse.json({ ok: false, msg: "手机号不能为空" }, { status: 400 });
    }

    let savedPath: string | null = null;

    // ✅ 保存图片
    if (file) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const filename = `${Date.now()}_${file.name}`;
      const fullPath = path.join(uploadDir, filename);
      fs.writeFileSync(fullPath, buffer);

      // 前端可访问路径
      savedPath = `/uploads/contact/${filename}`;
    }

    // ✅ 保存到数据库
    const record = await prisma.contactRequest.create({
      data: {
        phone,
        message,
        imageUrl: savedPath,
        status: "pending",
      },
    });

    return NextResponse.json({ ok: true, data: record });
  } catch (err) {
    console.error("❌ 联系我们提交接口错误：", err);
    return NextResponse.json({ ok: false, msg: "服务器错误" }, { status: 500 });
  }
}
