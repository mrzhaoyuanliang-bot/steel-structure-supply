import { NextResponse } from "next/server";
import { getDB } from "@/lib/db";

export async function GET() {
  try {
    const db = await getDB();
    const [rows] = await db.query(
      `SELECT id, file_name, record_count, file_url, upload_time
       FROM upload_logs
       ORDER BY id DESC`
    );
    await db.end();

    return NextResponse.json({ ok: true, logs: rows });
  } catch (err) {
    console.error("❌ 获取上传记录失败:", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : typeof err === "string" ? err : "查询失败",
      },
      { status: 500 }
    );
  }
}
