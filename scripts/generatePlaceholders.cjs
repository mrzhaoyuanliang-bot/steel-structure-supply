/**
 * 自动生成 price-rules 站位结构
 * 运行方式：
 *    node scripts/generatePlaceholders.js
 */

const fs = require("fs");
const path = require("path");

// 根目录（以当前脚本所在目录为基准）
const ROOT = path.join(__dirname, "..");

// 目标目录
const BASE_DIR = path.join(ROOT, "src/components/admin/price-rules");

// 定义要生成的文件结构
const folders = {
  data: ["productTypes.ts", "hotThickness.ts", "hotWidth.ts", "materials.ts", "usageTypes.ts"],
  modules: [
    "strip_hot.ts",
    "strip_gi.ts",
    "coil_gi.ts",
    "coil_ppgi.ts",
    "h_steel.ts",
    "i_steel.ts",
    "c_steel.ts",
    "z_steel.ts",
    "u_steel.ts",
    "pipe_square.ts",
    "pipe_gi_square.ts",
    "pipe_weld.ts",
    "pipe_gi.ts",
    "angle_steel.ts",
    "angle_gi_steel.ts",
    "channel_steel.ts",
    "channel_gi_steel.ts",
    "flat_steel.ts",
    "flat_hot_steel.ts",
    "flat_gi_steel.ts",
    "round_steel.ts",
    "round_gi_steel.ts",
    "usage.ts",
  ],
  ConditionInputs: [
    "ThicknessInput.tsx",
    "WidthInput.tsx",
    "MaterialInput.tsx",
    "UsageInput.tsx",
    "DefaultInput.tsx",
  ],
};

// 确保 price-rules 目录存在
if (!fs.existsSync(BASE_DIR)) {
  fs.mkdirSync(BASE_DIR, { recursive: true });
  console.log("📁 创建目录:", BASE_DIR);
}

// 创建子目录并写入空文件
Object.entries(folders).forEach(([folder, files]) => {
  const folderPath = path.join(BASE_DIR, folder);

  if (!fs.existsSync(folderPath)) {
    fs.mkdirSync(folderPath, { recursive: true });
    console.log("📁 创建子目录:", folderPath);
  }

  files.forEach((file) => {
    const filePath = path.join(folderPath, file);

    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, "// placeholder");
      console.log("📄 创建文件:", filePath);
    } else {
      console.log("✔ 已存在，跳过:", filePath);
    }
  });
});

console.log("\n🎉 所有占位文件已生成完毕！");
