import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import * as XLSX from "xlsx";

const prisma = new PrismaClient();

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);

    const productIdParam = searchParams.get("productId");
    const behavior = searchParams.get("behavior") || "all";
    const daysParam = searchParams.get("days") || "7";
    const keyword = (searchParams.get("q") || "").trim();

    const where: Record<string, unknown> = {};

    if (productIdParam) {
      const pid = Number(productIdParam);
      if (!Number.isNaN(pid)) where.productId = pid;
    }

    if (behavior && behavior !== "all") {
      where.behavior = behavior;
    }

    const days = Number(daysParam);
    if (!Number.isNaN(days) && days > 0) {
      const from = new Date();
      from.setDate(from.getDate() - days);
      where.createdAt = { gte: from };
    }

    if (keyword) {
      where.OR = [
        { page: { contains: keyword } },
        { behavior: { contains: keyword } },
        { detail: { contains: keyword } },
        { productName: { contains: keyword } },
      ];
    }

    const logs = await prisma.user_behavior.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 5000, // 防止一次性太多
    });

    // 组装导出数据
    const rows = logs.map((l) => ({
      时间: l.createdAt.toISOString().replace("T", " ").slice(0, 19),
      行为类型: l.behavior || "",
      页面: l.page || "",
      产品ID: l.productId || ("" as any),
      产品名称: l.productName || "",
      规格: l.specification || "",
      详情: l.detail || "",
      停留秒数: l.duration || ("" as any),
      值: l.value || ("" as any),
      设备: l.device || "",
      操作系统: l.os || "",
      浏览器: l.browser || "",
      IP: l.ip || "",
      来源地址: l.sourceUrl || "",
      UA: l.ua || "",
      纬度: l.latitude || ("" as any),
      经度: l.longitude || ("" as any),
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "behavior_logs");

    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        // ⚠️ 文件名用 ASCII，避免 ByteString 错误
        "Content-Disposition": 'attachment; filename="behavior-logs.xlsx"',
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    });
  } catch (err) {
    console.error("❌ 导出日志失败:", err);
    return NextResponse.json({ ok: false, error: "导出失败" }, { status: 500 });
  }
}
