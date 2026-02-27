// src/app/api/admin/add-spec-fields/route.ts
// Add specJson and specGeneratedAt fields to product_base_price table
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST() {
  try {
    // Add specJson field if it doesn't exist
    try {
      await prisma.$executeRaw`ALTER TABLE product_base_price ADD COLUMN specJson JSON`;
    } catch (e) {
      // Column might already exist, ignore error
      const error = e instanceof Error ? e : null;
      if (!error || !error.message.includes("Duplicate column name")) {
        throw e;
      }
    }

    // Add specGeneratedAt field if it doesn't exist
    try {
      await prisma.$executeRaw`ALTER TABLE product_base_price ADD COLUMN specGeneratedAt DATETIME(3)`;
    } catch (e) {
      // Column might already exist, ignore error
      const error = e instanceof Error ? e : null;
      if (!error || !error.message.includes("Duplicate column name")) {
        throw e;
      }
    }

    return NextResponse.json({
      ok: true,
      message: "specJson and specGeneratedAt fields added successfully",
    });
  } catch (error) {
    console.error("Error adding spec fields:", error);
    const errorMessage = error instanceof Error ? error.message : "Failed to add spec fields";
    return NextResponse.json({
      ok: false,
      error: errorMessage,
    });
  }
}
