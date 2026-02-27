// src/app/api/admin/backfill-thumbnails/route.ts
// 管理员后台缩略图补齐接口
import { NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    console.log("🚀 开始执行缩略图补齐脚本...");

    // 执行 TypeScript 脚本
    const { stdout, stderr } = await execAsync("npx tsx scripts/backfill-thumbs.ts", {
      cwd: process.cwd(),
      timeout: 300000, // 5分钟超时
    });

    if (stderr && !stderr.includes("WARN")) {
      console.error("脚本执行错误:", stderr);
      return NextResponse.json({
        ok: false,
        error: "脚本执行失败",
        details: stderr,
      });
    }

    console.log("✅ 缩略图补齐脚本执行完成");
    console.log("输出:", stdout);

    return NextResponse.json({
      ok: true,
      message: "缩略图补齐完成",
      output: stdout,
    });
  } catch (error: unknown) {
    console.error("❌ 缩略图补齐失败:", error);
    const message = error instanceof Error ? error.message : "执行失败";
    return NextResponse.json(
      {
        ok: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
