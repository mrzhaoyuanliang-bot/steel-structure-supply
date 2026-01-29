// src/app/api/admin/notification/contact-count/route.ts
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ ok: true, count: 0 });
}
