import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const item = await prisma.contactRequest.findUnique({
      where: { id: Number(params.id) },
    });

    return NextResponse.json({ ok: true, item });
  } catch {
    return NextResponse.json({ ok: false });
  }
}
