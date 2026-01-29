import { NextResponse } from "next/server";
import { getDB } from "@/lib/db";

// ✅ 获取管理员列表
export async function GET() {
  try {
    const db = await getDB();
    const [rows] = await db.query(
      "SELECT id, username, role, last_login, created_at FROM admin_users ORDER BY id DESC"
    );
    await db.end();
    return NextResponse.json(rows);
  } catch (error) {
    console.error("❌ 获取管理员失败:", error);
    return NextResponse.json({ error: "数据库查询失败" }, { status: 500 });
  }
}

// ✅ 添加管理员
export async function POST(req: Request) {
  try {
    const db = await getDB();
    const data = await req.json();
    const { username, password, role } = data;

    await db.query("INSERT INTO admin_users (username, password, role) VALUES (?, ?, ?)", [
      username,
      password,
      role || "editor",
    ]);

    await db.end();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("❌ 添加管理员失败:", error);
    return NextResponse.json({ error: "写入失败" }, { status: 500 });
  }
}

// ✅ 删除管理员
export async function DELETE(req: Request) {
  try {
    const db = await getDB();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    await db.query("DELETE FROM admin_users WHERE id = ?", [id]);
    await db.end();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("❌ 删除失败:", error);
    return NextResponse.json({ error: "删除失败" }, { status: 500 });
  }
}
