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
  } catch (err: any) {
    console.error("❌ 获取上传记录失败:", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? (err instanceof Error ? err.message : String(err)) : "查询失败",
      },
      { status: 500 }
    );
  }
}
