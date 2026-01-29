#!/usr/bin/env npx tsx

// scripts/backfill-thumbs.ts
// 历史图片缩略图补齐脚本
import { PrismaClient } from "@prisma/client";
import path from "path";
import fs from "fs/promises";
import sharp from "sharp";

const prisma = new PrismaClient();

// 配置路径
const PUBLIC_DIR = path.join(process.cwd(), "public");
const UPLOADS_DIR = path.join(PUBLIC_DIR, "uploads");

// 产品图片目录
const PRODUCT_MAIN_DIR = path.join(UPLOADS_DIR, "products", "main");
const PRODUCT_GALLERY_DIR = path.join(UPLOADS_DIR, "products", "gallery");

// 项目图片目录
const PROJECT_COVERS_DIR = path.join(UPLOADS_DIR, "projects", "covers");

// 日志记录
const log = {
  info: (msg: string) => console.log(`[INFO] ${msg}`),
  warn: (msg: string) => console.warn(`[WARN] ${msg}`),
  error: (msg: string) => console.error(`[ERROR] ${msg}`),
};

// 确保目录存在
async function ensureDir(dir: string) {
  try {
    await fs.access(dir);
  } catch {
    await fs.mkdir(dir, { recursive: true });
  }
}

// 生成缩略图
async function generateThumbnail(imagePath: string, outputPath: string): Promise<boolean> {
  try {
    // 检查原图是否存在
    await fs.access(imagePath);

    const imageBuffer = await fs.readFile(imagePath);

    await sharp(imageBuffer)
      .resize(640, null, {
        withoutEnlargement: true,
        fit: "inside",
      })
      .rotate()
      .webp({ quality: 70 })
      .toFile(outputPath);

    return true;
  } catch (error) {
    log.error(`生成缩略图失败: ${imagePath} -> ${outputPath}: ${error}`);
    return false;
  }
}

// 获取文件扩展名之前的文件名
function getBaseName(filename: string): string {
  return path.basename(filename, path.extname(filename));
}

// 处理产品缩略图
async function processProductThumbnails() {
  log.info("开始处理产品缩略图...");

  // 获取所有没有缩略图的产品
  const products = await prisma.product.findMany({
    where: {
      AND: [
        { main_image: { not: null } },
        {
          OR: [{ main_image_thumb: null }, { main_image_thumb: "" }],
        },
      ],
    },
    select: {
      id: true,
      main_image: true,
      main_image_thumb: true,
    },
  });

  log.info(`找到 ${products.length} 个需要补齐缩略图的产品`);

  for (const product of products) {
    if (!product.main_image) continue;

    // 构建文件路径
    const imagePath = path.join(PUBLIC_DIR, product.main_image);
    const baseName = getBaseName(product.main_image);
    const thumbFilename = `thumb_${baseName}.webp`;

    // 确定缩略图路径
    let thumbPath: string;
    if (product.main_image.includes("/products/main/")) {
      thumbPath = path.join(PRODUCT_MAIN_DIR, thumbFilename);
    } else if (product.main_image.includes("/products/gallery/")) {
      thumbPath = path.join(PRODUCT_GALLERY_DIR, thumbFilename);
    } else {
      log.warn(`产品 ${product.id} 的图片路径不匹配: ${product.main_image}`);
      continue;
    }

    // 确保目录存在
    await ensureDir(path.dirname(thumbPath));

    // 生成缩略图
    const success = await generateThumbnail(imagePath, thumbPath);

    if (success) {
      // 生成缩略图URL
      const thumbUrl = product.main_image.replace(
        /\/[^/]+\.(jpg|jpeg|png|webp|gif)$/i,
        `/${thumbFilename}`
      );

      // 更新数据库
      await prisma.product.update({
        where: { id: product.id },
        data: { main_image_thumb: thumbUrl },
      });

      log.info(`✅ 产品 ${product.id} 缩略图生成完成: ${thumbUrl}`);
    } else {
      log.error(`❌ 产品 ${product.id} 缩略图生成失败`);
    }
  }
}

// 处理项目缩略图
async function processProjectThumbnails() {
  log.info("开始处理项目缩略图...");

  // 获取所有没有缩略图的项目
  const projects = await prisma.project.findMany({
    where: {
      AND: [
        { heroImage: { not: null } },
        {
          OR: [{ heroImageThumb: null }, { heroImageThumb: "" }],
        },
      ],
    },
    select: {
      id: true,
      heroImage: true,
      heroImageThumb: true,
    },
  });

  log.info(`找到 ${projects.length} 个需要补齐缩略图的项目`);

  for (const project of projects) {
    if (!project.heroImage) continue;

    // 构建文件路径
    const imagePath = path.join(PUBLIC_DIR, project.heroImage);
    const baseName = getBaseName(project.heroImage);
    const thumbFilename = `thumb_${baseName}.webp`;
    const thumbPath = path.join(PROJECT_COVERS_DIR, thumbFilename);

    // 确保目录存在
    await ensureDir(PROJECT_COVERS_DIR);

    // 生成缩略图
    const success = await generateThumbnail(imagePath, thumbPath);

    if (success) {
      // 生成缩略图URL
      const thumbUrl = project.heroImage.replace(
        /\/[^/]+\.(jpg|jpeg|png|webp|gif)$/i,
        `/${thumbFilename}`
      );

      // 更新数据库
      await prisma.project.update({
        where: { id: project.id },
        data: { heroImageThumb: thumbUrl },
      });

      log.info(`✅ 项目 ${project.id} 缩略图生成完成: ${thumbUrl}`);
    } else {
      log.error(`❌ 项目 ${project.id} 缩略图生成失败`);
    }
  }
}

// 主函数
async function main() {
  try {
    log.info("开始历史图片缩略图补齐...");

    await ensureDir(PRODUCT_MAIN_DIR);
    await ensureDir(PRODUCT_GALLERY_DIR);
    await ensureDir(PROJECT_COVERS_DIR);

    await processProductThumbnails();
    await processProjectThumbnails();

    log.info("🎉 历史图片缩略图补齐完成!");
  } catch (error) {
    log.error(`脚本执行失败: ${error}`);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// 只有直接运行此脚本时才执行
if (require.main === module) {
  main();
}
