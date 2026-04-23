#!/usr/bin/env npx tsx

// scripts/backfill-gallery-thumbs.ts
// 补齐产品/项目图库缩略图（thumb_*.webp）
import { PrismaClient } from "@prisma/client";
import path from "path";
import fs from "fs/promises";
import { existsSync } from "fs";
import sharp from "sharp";

const prisma = new PrismaClient();

const PUBLIC_DIR = path.join(process.cwd(), "public");
const THUMB_WIDTH_GALLERY = 360;

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");

const log = {
  info: (msg: string) => console.log(`[INFO] ${msg}`),
  warn: (msg: string) => console.warn(`[WARN] ${msg}`),
  error: (msg: string) => console.error(`[ERROR] ${msg}`),
  ok: (msg: string) => console.log(`[OK] ${msg}`),
};

function toArray(raw: any): string[] {
  if (Array.isArray(raw)) return raw.filter((x) => typeof x === "string") as string[];
  if (typeof raw === "string" && raw.trim()) {
    const s = raw.trim();
    if (s.startsWith("[") && s.endsWith("]")) {
      try {
        const arr = JSON.parse(s);
        return Array.isArray(arr) ? (arr.filter((x) => typeof x === "string") as string[]) : [];
      } catch {
        return [];
      }
    }
    return s
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  }
  return [];
}

function isLocalImage(url: string) {
  const u = String(url || "").trim();
  if (!u) return false;
  if (!u.startsWith("/")) return false;
  return /\.(jpg|jpeg|png|webp|gif)$/i.test(u);
}

function isRasterImage(url: string) {
  return /\.(jpg|jpeg|png|webp)$/i.test(url);
}

function buildThumbUrl(url: string) {
  const clean = String(url || "")
    .split("?")[0]
    .split("#")[0];
  if (!clean || !clean.startsWith("/")) return null;
  const dir = path.posix.dirname(clean);
  const base = path.posix.basename(clean, path.posix.extname(clean));
  if (!base || base.startsWith("thumb_")) return null;
  return `${dir}/thumb_${base}.webp`;
}

async function ensureDirByUrl(url: string) {
  const clean = url.replace(/^\/+/, "");
  const abs = path.join(PUBLIC_DIR, clean);
  const dir = path.dirname(abs);
  await fs.mkdir(dir, { recursive: true });
  return abs;
}

async function generateThumb(srcUrl: string, thumbUrl: string, width: number) {
  const srcAbs = path.join(PUBLIC_DIR, srcUrl.replace(/^\/+/, ""));
  if (!existsSync(srcAbs)) {
    log.warn(`原图不存在，跳过: ${srcUrl}`);
    return false;
  }

  const thumbAbs = await ensureDirByUrl(thumbUrl);

  if (existsSync(thumbAbs)) {
    return true;
  }

  if (DRY_RUN) {
    log.info(`[DRY RUN] 生成缩略图: ${srcUrl} -> ${thumbUrl}`);
    return true;
  }

  await sharp(srcAbs)
    .resize(width, null, { withoutEnlargement: true, fit: "inside" })
    .rotate()
    .webp({ quality: 70 })
    .toFile(thumbAbs);

  return true;
}

async function processProductGallery() {
  log.info("开始处理产品图库缩略图...");
  const products = await prisma.product.findMany({
    where: { gallery: { not: null } },
    select: { id: true, gallery: true },
  });

  let total = 0;
  let created = 0;
  let skipped = 0;

  for (const p of products) {
    const gallery = toArray(p.gallery);
    if (gallery.length === 0) continue;

    for (const url of gallery) {
      if (!isLocalImage(url) || !isRasterImage(url)) {
        skipped++;
        continue;
      }

      const thumbUrl = buildThumbUrl(url);
      if (!thumbUrl) {
        skipped++;
        continue;
      }

      total++;
      const ok = await generateThumb(url, thumbUrl, THUMB_WIDTH_GALLERY);
      if (ok) created++;
    }
  }

  log.ok(`产品图库缩略图处理完成: 生成/存在 ${created} / 目标 ${total} / 跳过 ${skipped}`);
}

async function processProjectGallery() {
  log.info("开始处理项目图库缩略图...");
  const projects = await prisma.project.findMany({
    where: { galleryJson: { not: null } },
    select: { id: true, title: true, galleryJson: true, galleryThumbJson: true },
  });

  let total = 0;
  let updated = 0;
  let created = 0;

  for (const project of projects) {
    const gallery = toArray(project.galleryJson);
    if (gallery.length === 0) continue;

    const existing = Array.isArray(project.galleryThumbJson)
      ? (project.galleryThumbJson as Array<{ original: string; thumbnail: string }>)
      : [];
    const map = new Map<string, string>();
    existing.forEach((t) => {
      if (t && t.original && t.thumbnail) map.set(t.original, t.thumbnail);
    });

    let changed = false;

    for (const url of gallery) {
      if (!isLocalImage(url) || !isRasterImage(url)) continue;

      total++;
      const thumbUrl = buildThumbUrl(url);
      if (!thumbUrl) continue;

      if (!map.has(url)) {
        map.set(url, thumbUrl);
        changed = true;
      }

      const ok = await generateThumb(url, thumbUrl, THUMB_WIDTH_GALLERY);
      if (ok) created++;
    }

    if (changed && !DRY_RUN) {
      const next = Array.from(map.entries()).map(([original, thumbnail]) => ({
        original,
        thumbnail,
      }));

      await prisma.project.update({
        where: { id: project.id },
        data: { galleryThumbJson: next },
      });
      updated++;
      log.ok(`项目 ${project.id} 更新 galleryThumbJson (${project.title || ""})`);
    } else if (changed && DRY_RUN) {
      log.info(`[DRY RUN] 项目 ${project.id} 将更新 galleryThumbJson`);
    }
  }

  log.ok(`项目图库缩略图处理完成: 生成/存在 ${created} / 目标 ${total} / 更新 ${updated}`);
}

async function main() {
  try {
    log.info(`开始补齐图库缩略图${DRY_RUN ? "（DRY RUN）" : ""}...`);
    await processProductGallery();
    await processProjectGallery();
    log.ok("全部完成");
  } catch (e) {
    log.error(`执行失败: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
