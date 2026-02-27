#!/usr/bin/env node

/**
 * 产品图片数据修复脚本
 * 修复问题：
 * 1. 图片路径不以 / 开头（非http开头的情况）
 * 2. main_image_thumb 为空时设置为 main_image
 */

import { PrismaClient } from "@prisma/client";

/**
 * 规范化图片路径函数
 */
function normalizePath(imagePath) {
  if (!imagePath) return null;
  const path = String(imagePath).trim();
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return path.startsWith("/") ? path : `/${path}`;
}

/**
 * 执行数据修复
 */
async function fixProductImages() {
  const prisma = new PrismaClient();

  try {
    console.log("🚀 开始修复产品图片数据...");

    // 1. 获取所有产品数据
    const products = await prisma.product.findMany({
      select: {
        id: true,
        name: true,
        main_image: true,
        main_image_thumb: true,
        gallery: true,
      },
    });

    console.log(`📊 找到 ${products.length} 个产品需要检查`);

    let fixedCount = 0;
    let thumbFixCount = 0;
    let pathFixCount = 0;

    // 2. 逐个检查并修复
    for (const product of products) {
      let needsUpdate = false;
      let updates = {};

      // 检查并修复 main_image 路径
      const currentMainImage = product.main_image;
      const normalizedMainImage = normalizePath(currentMainImage);

      if (currentMainImage !== normalizedMainImage) {
        updates.main_image = normalizedMainImage;
        needsUpdate = true;
        pathFixCount++;
        console.log(
          `🔧 产品 ${product.id} (${product.name}) 主图路径: "${currentMainImage}" -> "${normalizedMainImage}"`
        );
      }

      // 检查并修复 main_image_thumb
      let finalThumb = normalizePath(product.main_image_thumb);

      // 如果 thumb 为空，设置为 main_image
      if (!finalThumb && normalizedMainImage) {
        finalThumb = normalizedMainImage;
        needsUpdate = true;
        thumbFixCount++;
        console.log(`🖼️ 产品 ${product.id} (${product.name}) 缩略图为空，设置为: "${finalThumb}"`);
      }
      // 如果 thumb 路径不规范，修复路径
      else if (product.main_image_thumb !== finalThumb) {
        updates.main_image_thumb = finalThumb;
        needsUpdate = true;
        pathFixCount++;
        console.log(
          `🔧 产品 ${product.id} (${product.name}) 缩略图路径: "${product.main_image_thumb}" -> "${finalThumb}"`
        );
      }

      // 3. 修复 gallery 中的图片路径
      if (product.gallery) {
        try {
          let galleryArray = Array.isArray(product.gallery)
            ? product.gallery
            : JSON.parse(product.gallery);

          if (Array.isArray(galleryArray)) {
            const fixedGallery = galleryArray.map((item) => {
              if (typeof item === "string") {
                const normalized = normalizePath(item);
                if (item !== normalized) {
                  pathFixCount++;
                  console.log(`🔧 产品 ${product.id} gallery 路径: "${item}" -> "${normalized}"`);
                }
                return normalized;
              }
              return item;
            });

            if (JSON.stringify(galleryArray) !== JSON.stringify(fixedGallery)) {
              updates.gallery = fixedGallery;
              needsUpdate = true;
            }
          }
        } catch (e) {
          console.warn(`⚠️ 产品 ${product.id} gallery 数据解析失败:`, e.message);
        }
      }

      // 4. 如果需要更新，执行数据库更新
      if (needsUpdate) {
        await prisma.product.update({
          where: { id: product.id },
          data: updates,
        });
        fixedCount++;
        console.log(`✅ 产品 ${product.id} (${product.name}) 修复完成`);
      }
    }

    console.log("\n📈 修复统计:");
    console.log(`- 总产品数: ${products.length}`);
    console.log(`- 修复产品数: ${fixedCount}`);
    console.log(`- 路径修复数: ${pathFixCount}`);
    console.log(`- 缩略图补全数: ${thumbFixCount}`);

    // 5. 验证修复结果（抽样检查）
    console.log("\n🔍 验证修复结果...");
    const sampleProducts = await prisma.product.findMany({
      take: 5,
      select: {
        id: true,
        name: true,
        main_image: true,
        main_image_thumb: true,
      },
    });

    sampleProducts.forEach((product) => {
      console.log(
        `✓ 产品 ${product.id}: main="${product.main_image}", thumb="${product.main_image_thumb}"`
      );
    });

    console.log("\n🎉 数据修复完成！");
  } catch (error) {
    console.error("❌ 修复过程中发生错误:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * 生成 SQL 修复脚本（可选）
 */
function generateSQLScript() {
  const sql = `
-- 产品图片数据修复 SQL 脚本
-- 修复路径不以 / 开头的问题
UPDATE product 
SET main_image = CONCAT('/', main_image) 
WHERE main_image IS NOT NULL 
AND main_image != '' 
AND main_image NOT LIKE 'http://%' 
AND main_image NOT LIKE 'https://%' 
AND main_image NOT LIKE '/%';

UPDATE product 
SET main_image_thumb = CONCAT('/', main_image_thumb) 
WHERE main_image_thumb IS NOT NULL 
AND main_image_thumb != '' 
AND main_image_thumb NOT LIKE 'http://%' 
AND main_image_thumb NOT LIKE 'https://%' 
AND main_image_thumb NOT LIKE '/%';

-- 修复 main_image_thumb 为空的情况
UPDATE product 
SET main_image_thumb = main_image 
WHERE (main_image_thumb IS NULL OR main_image_thumb = '') 
AND main_image IS NOT NULL 
AND main_image != '';

-- 查看修复结果（可选）
SELECT 
  id, 
  name, 
  main_image, 
  main_image_thumb,
  CASE 
    WHEN main_image_thumb IS NULL OR main_image_thumb = '' THEN '缺少缩略图'
    WHEN main_image_thumb NOT LIKE '/%' AND main_image_thumb NOT LIKE 'http://%' THEN '路径不规范'
    ELSE '正常'
  END as status
FROM product 
ORDER BY id DESC 
LIMIT 10;
`;

  console.log("生成的 SQL 修复脚本:\n");
  console.log(sql);
}

// 主程序
const command = process.argv[2];

if (command === "sql") {
  generateSQLScript();
} else {
  fixProductImages()
    .then(() => {
      console.log("脚本执行完成");
      process.exit(0);
    })
    .catch((error) => {
      console.error("脚本执行失败:", error);
      process.exit(1);
    });
}

export { fixProductImages, generateSQLScript };
