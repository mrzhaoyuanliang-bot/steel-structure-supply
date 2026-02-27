#!/usr/bin/env tsx

import { PrismaClient } from "@prisma/client";
import { existsSync, mkdirSync, unlinkSync } from "fs";
import { join, dirname, basename, extname } from "path";
import sharp from "sharp";

// 配置
const CONFIG = {
  THUMB_WIDTH: 640,
  THUMB_QUALITY: 75,
  GALLERY_THUMB_DIR: "/public/uploads/projects/gallery-thumbs",
  UPLOADS_DIR: "/public/uploads",
  DRY_RUN: false,
};

// 类型定义
interface ProjectRecord {
  id: number;
  title: string;
  galleryJson: any;
  galleryThumbJson: any;
}

// 工具函数
function log(message: string) {
  console.log(`[${new Date().toISOString()}] ${message}`);
}

function logSuccess(message: string) {
  console.log(`✅ ${message}`);
}

function logError(message: string) {
  console.log(`❌ ${message}`);
}

function logInfo(message: string) {
  console.log(`ℹ️  ${message}`);
}

// 获取命令行参数
function parseArgs() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const help = args.includes("--help") || args.includes("-h");

  if (help) {
    console.log(`
使用方法:
  node scripts/generate-project-gallery-thumbs.ts [选项]

选项:
  --dry-run    预演模式，不实际生成文件和更新数据库
  --help, -h   显示帮助信息

示例:
  node scripts/generate-project-gallery-thumbs.ts --dry-run  # 预演
  node scripts/generate-project-gallery-thumbs.ts            # 正式执行
    `);
    process.exit(0);
  }

  CONFIG.DRY_RUN = dryRun;
  logInfo(`模式: ${dryRun ? "DRY RUN (预演)" : "EXECUTE (执行)"}`);
}

// 获取项目根目录
function getProjectRoot(): string {
  const cwd = process.cwd();
  if (existsSync(join(cwd, "package.json")) && existsSync(join(cwd, "prisma"))) {
    return cwd;
  }
  throw new Error("请在项目根目录执行此脚本");
}

// 确保目录存在
function ensureDir(dirPath: string): void {
  const fullPath = getProjectRoot() + dirPath;
  if (!existsSync(fullPath)) {
    mkdirSync(fullPath, { recursive: true });
    logInfo(`创建目录: ${fullPath}`);
  }
}

// 检查文件是否存在
function fileExists(relativePath: string): boolean {
  let path = relativePath;
  if (!path.includes("/public/")) {
    path = path.startsWith("/") ? "/public" + path : "/public/" + path;
  }
  const fullPath = getProjectRoot() + path;
  return existsSync(fullPath);
}

// 生成缩略图路径
function generateGalleryThumbPath(originalPath: string): string {
  const originalBasename = basename(originalPath, extname(originalPath));
  return `${CONFIG.GALLERY_THUMB_DIR}/${originalBasename}.webp`;
}

// 生成缩略图
async function generateThumbnail(originalPath: string, thumbPath: string): Promise<boolean> {
  try {
    let originalPathWithPublic = originalPath;
    if (!originalPath.includes("/public/")) {
      originalPathWithPublic = originalPath.startsWith("/")
        ? "/public" + originalPath
        : "/public/" + originalPath;
    }

    const fullOriginalPath = getProjectRoot() + originalPathWithPublic;
    const fullThumbPath = getProjectRoot() + thumbPath;

    // 确保缩略图目录存在
    ensureDir(dirname(thumbPath));

    // 检查原图是否存在
    if (!existsSync(fullOriginalPath)) {
      logError(`原图文件不存在: ${fullOriginalPath}`);
      return false;
    }

    // 使用 sharp 生成缩略图
    await sharp(fullOriginalPath)
      .resize(CONFIG.THUMB_WIDTH, null, {
        withoutEnlargement: true,
        fit: "inside",
      })
      .webp({ quality: CONFIG.THUMB_QUALITY })
      .toFile(fullThumbPath);

    logSuccess(`生成缩略图: ${thumbPath}`);
    return true;
  } catch (error) {
    logError(
      `生成缩略图失败 ${originalPath}: ${error instanceof Error ? error.message : String(error)}`
    );
    return false;
  }
}

// 主处理函数
async function processProjectGalleryThumbnails() {
  const prisma = new PrismaClient();
  const stats = {
    total: 0,
    processed: 0,
    success: 0,
    failed: 0,
    skipped: 0,
    failures: [] as string[],
  };

  try {
    log("开始处理项目图库缩略图...");

    // 查找有图库的项目
    const projects = await prisma.project.findMany({
      where: {
        galleryJson: {
          not: null,
        },
      },
      select: {
        id: true,
        title: true,
        galleryJson: true,
      },
    });

    stats.total = projects.length;
    logInfo(`找到 ${stats.total} 个有图库的项目`);

    if (stats.total === 0) {
      logInfo("没有需要处理的项目");
      return;
    }

    // 确保缩略图目录存在
    ensureDir(CONFIG.GALLERY_THUMB_DIR);

    // 处理每个项目
    for (const project of projects) {
      stats.processed++;

      try {
        // 解析图库JSON
        const galleryImages = Array.isArray(project.galleryJson) ? project.galleryJson : [];
        const existingThumbnails: any[] = [];

        if (galleryImages.length === 0) {
          stats.skipped++;
          logInfo(`跳过项目 ${project.id}: ${project.title} (图库为空)`);
          continue;
        }

        // 生成所有图片的缩略图路径
        const thumbnailMap: { [key: string]: string } = {};
        let hasNewThumbnails = false;

        for (const imageUrl of galleryImages) {
          if (typeof imageUrl !== "string" || !imageUrl.trim()) {
            continue;
          }

          // 检查是否已有缩略图
          const existingThumb = existingThumbnails.find(
            (thumb: any) => typeof thumb === "object" && thumb.original === imageUrl
          );

          if (
            existingThumb &&
            typeof existingThumb === "object" &&
            typeof existingThumb.thumbnail === "string" &&
            fileExists(existingThumb.thumbnail)
          ) {
            thumbnailMap[imageUrl] = existingThumb.thumbnail;
            continue;
          }

          // 检查原图是否存在
          if (!fileExists(imageUrl)) {
            logError(`项目 ${project.id}: ${project.title} - 原图文件不存在: ${imageUrl}`);
            stats.failed++;
            continue;
          }

          // 生成缩略图路径
          const thumbPath = generateGalleryThumbPath(imageUrl);
          thumbnailMap[imageUrl] = thumbPath;
          hasNewThumbnails = true;

          // 在 DRY RUN 模式下只记录，不实际生成
          if (CONFIG.DRY_RUN) {
            logInfo(`[DRY RUN] 将生成缩略图: ${imageUrl} -> ${thumbPath}`);
            continue;
          }

          // 生成缩略图
          const success = await generateThumbnail(imageUrl, thumbPath);

          if (!success) {
            stats.failed++;
            const errorMsg = `项目 ${project.id}: ${project.title} - 生成缩略图失败: ${imageUrl}`;
            stats.failures.push(errorMsg);
          }
        }

        // 暂时跳过数据库更新，只生成缩略图
        if (!CONFIG.DRY_RUN) {
          stats.success++;
        }
      } catch (error) {
        stats.failed++;
        const errorMsg = `处理项目 ${project.id}: ${project.title} 失败: ${error instanceof Error ? error.message : String(error)}`;
        stats.failures.push(errorMsg);
        logError(errorMsg);
      }
    }

    // 输出统计信息
    log("\n=== 处理完成 ===");
    logInfo(`总数量: ${stats.total}`);
    logInfo(`已处理: ${stats.processed}`);
    logSuccess(`成功: ${stats.success}`);
    logInfo(`跳过: ${stats.skipped}`);
    logError(`失败: ${stats.failed}`);

    if (stats.failures.length > 0) {
      log("\n=== 失败列表 ===");
      stats.failures.forEach((failure, index) => {
        logError(`${index + 1}. ${failure}`);
      });
    }

    if (!CONFIG.DRY_RUN) {
      log("\n=== 提示 ===");
      if (stats.success > 0) {
        logSuccess(`缩略图已保存到: ${getProjectRoot()}${CONFIG.GALLERY_THUMB_DIR}`);
        logInfo("请确保 Web 服务器能访问该目录");
      }
      if (stats.failed > 0) {
        logInfo("请检查失败项目的原因，可以修复后重新运行脚本");
      }
    }
  } catch (error) {
    logError(`脚本执行失败: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// 检查依赖
async function checkDependencies() {
  try {
    await import("sharp");
  } catch (error) {
    logError("缺少 sharp 依赖，请安装: npm install sharp");
    process.exit(1);
  }
}

// 主入口
async function main() {
  parseArgs();
  checkDependencies();

  try {
    getProjectRoot();
  } catch (error) {
    logError(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  await processProjectGalleryThumbnails();
}

// 处理未捕获的异常
process.on("unhandledRejection", (reason, promise) => {
  logError(`未处理的 Promise 拒绝: ${reason}`);
  process.exit(1);
});

process.on("uncaughtException", (error) => {
  logError(`未捕获的异常: ${error.message}`);
  process.exit(1);
});

// 运行主函数
main();
