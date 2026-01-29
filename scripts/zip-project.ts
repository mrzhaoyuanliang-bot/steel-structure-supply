/**
 * 📦 gangxintong 一键打包脚本
 * 运行命令：npm run zip
 */

import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const projectRoot = process.cwd();
const zipName = "gangxintong-frontend.zip";
const zipPath = path.join(projectRoot, zipName);

// 删除旧压缩包
if (fs.existsSync(zipPath)) {
  fs.unlinkSync(zipPath);
  console.log("🧹 已删除旧 zip 文件");
}

// 压缩命令
const cmd = [
  `zip -r ${zipName} .`,
  `-x "node_modules/*"`,
  `-x ".next/*"`,
  `-x ".git/*"`,
  `-x "logs/*"`,
  `-x "*.DS_Store"`,
].join(" ");

// 执行压缩
console.log("🚀 正在打包项目，请稍候...");
execSync(cmd, { stdio: "inherit" });

const stats = fs.statSync(zipPath);
const sizeMB = (stats.size / 1024 / 1024).toFixed(2);

console.log(`✅ 打包完成：${zipName} (${sizeMB} MB)`);
console.log("📂 文件已生成于项目根目录，可直接上传到 /admin/memory 页面。");
