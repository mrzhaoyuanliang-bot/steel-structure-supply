import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { ok: false, msg: "This endpoint has been retired. Use /api/contact." },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}
