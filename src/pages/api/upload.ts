import formidable from "formidable";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import type { NextApiRequest, NextApiResponse } from "next";

export const config = {
  api: { bodyParser: false },
};

/**
 * 🔥 上传产品主图 / 多图
 * 支持：单张上传（更新 main_image） 或 多张上传（更新 gallery）
 * 请求参数：
 *   productId: 产品 ID
 *   type: "main" | "gallery"
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, msg: "只支持 POST 请求" });
  }

  const uploadDir = path.join(process.cwd(), "public/uploads/products");
  if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

  const form = formidable({
    multiples: true,
    uploadDir,
    keepExtensions: true,
    maxFileSize: 5 * 1024 * 1024, // 5MB
  });

  form.parse(req, async (err, fields, files) => {
    try {
      if (err) {
        console.error("❌ formidable 解析失败:", err);
        return res.status(500).json({ ok: false, msg: "上传失败" });
      }

      const productId = Number(
        Array.isArray(fields.productId) ? fields.productId[0] : fields.productId
      );
      const uploadType = Array.isArray(fields.type) ? fields.type[0] : fields.type || "main";

      if (!productId) {
        return res.status(400).json({ ok: false, msg: "缺少产品 ID" });
      }

      const fileList = Array.isArray(files.file)
        ? files.file
        : files.file
          ? [files.file]
          : [];
      const urls: string[] = [];

      for (const file of fileList) {
        if (!file) continue;
        const fileName = path.basename(file.filepath);
        const fileUrl = `/uploads/products/${fileName}`;
        urls.push(fileUrl);
      }

      if (urls.length === 0) {
        return res.status(400).json({ ok: false, msg: "未检测到上传文件" });
      }

      // ✅ 更新数据库字段
      if (uploadType === "main") {
        await prisma.product.update({
          where: { id: productId },
          data: { main_image: urls[0] },
        });
      } else {
        const product = await prisma.product.findUnique({ where: { id: productId } });
        const oldGallery = (product?.gallery as string[]) || [];
        const updatedGallery = [...oldGallery, ...urls];

        await prisma.product.update({
          where: { id: productId },
          data: { gallery: updatedGallery },
        });
      }

      return res.status(200).json({
        ok: true,
        type: uploadType,
        urls,
        msg: uploadType === "main" ? "主图上传成功" : "图片已添加到图集",
      });
    } catch (e) {
      console.error("❌ 上传出错:", e);
      return res.status(500).json({ ok: false, msg: "服务器错误" });
    }
  });
}
