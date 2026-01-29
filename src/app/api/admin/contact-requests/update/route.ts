import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function POST(req: Request) {
  try {
    const { id, status } = await req.json();

    await prisma.contactRequest.update({
      where: { id },
      data: { status },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("更新状态错误：", err);
    return NextResponse.json({ ok: false });
  }
}
