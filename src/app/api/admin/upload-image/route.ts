import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getUploadsRoot } from "@/utils/storage";
// ⭐ 修改 1: 使用全局 Prisma 实例
import { prisma } from "@/lib/prisma";

// ✅ Next.js App Router 新规范
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const productId = formData.get("productId");
    const category = (formData.get("category") as string) || "uncategorized";
    const main = formData.get("main") as File | null;
    const gallery = formData.getAll("gallery") as File[];

    if (!productId) {
      return NextResponse.json({ ok: false, error: "❌ 缺少 productId 参数" }, { status: 400 });
    }

    // ✅ 生成分类 + 产品ID 路径
    // 注意：这里使用的是本地文件系统。如果你部署到 Vercel，这里会失效，需要换成 OSS。
    // 如果是 VPS 或 Docker 部署，这样写没问题。
    const safeCategory = category.replace(/[^\w\u4e00-\u9fa5]/g, "_");
    const uploadDir = path.join(getUploadsRoot(), safeCategory, String(productId));

    // ✅ 确保文件夹存在
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

    // ✅ 保存文件函数
    const uploadFile = async (file: File, prefix = "") => {
      const buffer = Buffer.from(await file.arrayBuffer());
      const ext = path.extname(file.name) || ".jpg";
      const filename = `${prefix}${Date.now()}${ext}`;
      const filePath = path.join(uploadDir, filename);
      await fs.promises.writeFile(filePath, buffer);
      return `/uploads/${safeCategory}/${productId}/${filename}`;
    };

    // ✅ 主图
    let mainUrl: string | null = null;
    if (main) {
      mainUrl = await uploadFile(main, "main_");
    }

    // ✅ 附图
    const galleryUrls: string[] = [];
    for (let i = 0; i < gallery.length; i++) {
      const file = gallery[i];
      const url = await uploadFile(file, `gallery_${i}_`);
      galleryUrls.push(url);
    }

    // ✅ 更新数据库（写入图片路径）
    // 这里操作的是 Product 表，不是价格表，逻辑是独立的
    await prisma.product.update({
      where: { id: Number(productId) },
      data: {
        main_image: mainUrl ?? undefined,
        // 如果原本有图，这里 append 还是 replace 取决于你的业务，目前逻辑是 Replace (覆盖)
        gallery: galleryUrls.length ? galleryUrls : undefined,
      },
    });

    return NextResponse.json({
      ok: true,
      msg: "✅ 图片上传成功",
      main_image: mainUrl,
      gallery: galleryUrls,
    });
  } catch (err) {
    console.error("❌ 图片上传错误:", err);
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "图片上传失败",
      },
      { status: 500 }
    );
  }
}
