#!/usr/bin/env tsx

/**
 * 🔧 历史产品主图缩略图补全脚本
 *
 * 功能：
 * - 扫描已有 product.main_image（本地 uploads）
 * - 如果缺 thumb 就生成并回填 main_image_thumb
 * - 安全处理：只处理 /public/uploads 内文件；不存在就跳过；不要报错中断
 * - 输出处理统计：总数/生成数/跳过数/失败数
 */

import { PrismaClient } from "@prisma/client";
import fs from "fs/promises";
import path from "path";
import sharp from "sharp";

const prisma = new PrismaClient();

interface Stats {
  total: number;
  processed: number;
  skipped: number;
  failed: number;
  generated: number;
}

async function ensureDir(dir: string) {
  await fs.mkdir(dir, { recursive: true });
}

function sanitizeBaseName(name: string) {
  const base = path.basename(name || "upload").replace(/\s+/g, "_");
  return base.replace(/[^a-zA-Z0-9._-]/g, "");
}

async function generateThumbForExistingImage(
  imagePath: string,
  outputPath: string
): Promise<boolean> {
  try {
    // 检查原图是否存在
    const fullImagePath = path.join(process.cwd(), "public", imagePath);
    try {
      await fs.access(fullImagePath);
    } catch {
      return false; // 文件不存在
    }

    // 确保输出目录存在
    const outputDir = path.dirname(outputPath);
    await ensureDir(path.join(process.cwd(), "public", outputDir));

    // 读取原图并生成缩略图
    const imageBuffer = await fs.readFile(fullImagePath);

    await sharp(imageBuffer)
      .resize(640, null, {
        withoutEnlargement: true,
        fit: "inside",
      })
      .rotate()
      .webp({ quality: 70 })
      .toFile(path.join(process.cwd(), "public", outputPath));

    return true;
  } catch (error) {
    console.warn(`⚠️ 缩略图生成失败: ${imagePath} -> ${outputPath}`, error);
    return false;
  }
}

async function main() {
  console.log("🚀 开始处理历史产品主图缩略图补全...");

  const stats: Stats = {
    total: 0,
    processed: 0,
    skipped: 0,
    failed: 0,
    generated: 0,
  };

  try {
    // 获取所有有主图但缺缩略图的产品
    const products = await prisma.product.findMany({
      where: {
        main_image: {
          not: null,
        },
        main_image_thumb: null,
      },
      select: {
        id: true,
        name: true,
        main_image: true,
      },
    });

    stats.total = products.length;
    console.log(`📊 找到 ${products.length} 个需要处理的产品`);

    for (const product of products) {
      stats.processed++;

      const mainImage = product.main_image as string;

      // 跳过非本地上传的图片或默认图片
      if (!mainImage.startsWith("/uploads/") || mainImage.includes("thumb_")) {
        console.log(`⏭️ 跳过产品 ${product.id}: ${product.name} (${mainImage})`);
        stats.skipped++;
        continue;
      }

      // 解析路径并生成缩略图路径
      const pathParts = mainImage.split("/");
      const filename = pathParts[pathParts.length - 1];
      const dir = pathParts.slice(0, -1).join("/");
      const baseName = sanitizeBaseName(path.basename(filename, path.extname(filename)));
      const thumbFilename = `thumb_${baseName}.webp`;
      const thumbPath = `${dir}/${thumbFilename}`;

      console.log(`🔄 处理产品 ${product.id}: ${product.name}`);
      console.log(`   原图: ${mainImage}`);
      console.log(`   缩略图: ${thumbPath}`);

      // 生成缩略图
      const success = await generateThumbForExistingImage(mainImage, thumbPath);

      if (success) {
        // 更新数据库
        try {
          await prisma.product.update({
            where: { id: product.id },
            data: { main_image_thumb: thumbPath },
          });
          stats.generated++;
          console.log(`✅ 成功生成并更新缩略图: ${thumbPath}`);
        } catch (dbError) {
          console.error(`❌ 数据库更新失败: ${product.id}`, dbError);
          stats.failed++;
        }
      } else {
        stats.failed++;
        console.log(`❌ 缩略图生成失败: ${mainImage}`);
      }

      // 每10个产品输出一次进度
      if (stats.processed % 10 === 0) {
        console.log(`📈 进度: ${stats.processed}/${stats.total}`);
      }
    }
  } catch (error) {
    console.error("❌ 脚本执行出错:", error);
  } finally {
    await prisma.$disconnect();
  }

  // 输出最终统计
  console.log("\n" + "=".repeat(60));
  console.log("📊 处理完成统计:");
  console.log(`   总数: ${stats.total}`);
  console.log(`   已处理: ${stats.processed}`);
  console.log(`   跳过: ${stats.skipped}`);
  console.log(`   生成成功: ${stats.generated}`);
  console.log(`   失败: ${stats.failed}`);
  console.log("=".repeat(60));
}

// 运行脚本
main().catch(console.error);
