// src/app/api/admin/user-permissions/route.ts
import { NextRequest, NextResponse } from "next/server";
import { toBusinessIsoString } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import {
  createDefaultPermissionMap,
  isSupportedUserFeatureKey,
  USER_FEATURE_KEYS,
} from "@/lib/user-feature-permission-keys";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalizePhone(value: string | null) {
  return String(value || "").trim();
}

function toIsoOrNull(value: Date | string | null | undefined) {
  return toBusinessIsoString(value);
}

export async function GET(req: NextRequest) {
  try {
    const phone = normalizePhone(req.nextUrl.searchParams.get("phone"));

    const users = await prisma.user.findMany({
      where: phone
        ? {
            phone: {
              contains: phone,
            },
          }
        : undefined,
      orderBy: { id: "desc" },
      take: 400,
      select: {
        id: true,
        phone: true,
        role: true,
      },
    });

    const grouped = new Map(
      users.map((user) => [
        user.id,
        {
          userId: user.id,
          phone: user.phone,
          role: user.role,
          permissions: createDefaultPermissionMap(),
          updatedAt: null as string | null,
        },
      ])
    );

    if (users.length) {
      const rows = await prisma.userFeaturePermission.findMany({
        where: {
          userId: { in: users.map((user) => user.id) },
          featureKey: { in: [...USER_FEATURE_KEYS] },
        },
        select: {
          userId: true,
          featureKey: true,
          enabled: true,
          updatedAt: true,
        },
      });

      for (const row of rows) {
        const target = grouped.get(row.userId);
        if (!target) continue;

        if (isSupportedUserFeatureKey(row.featureKey)) {
          target.permissions[row.featureKey] = row.enabled === true;
        }

        const updatedAt = toIsoOrNull(row.updatedAt);
        if (updatedAt && (!target.updatedAt || updatedAt > target.updatedAt)) {
          target.updatedAt = updatedAt;
        }
      }
    }

    return NextResponse.json({ ok: true, rows: Array.from(grouped.values()) });
  } catch (error) {
    console.error("获取前台用户权限失败:", error);
    return NextResponse.json(
      {
        ok: false,
        msg:
          process.env.NODE_ENV === "development"
            ? `获取前台用户权限失败：${error instanceof Error ? error.message : "unknown error"}`
            : "获取前台用户权限失败",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as
      | {
          userId?: unknown;
          permissions?: Record<string, unknown>;
        }
      | null;

    const userId = Number(body?.userId);
    if (!Number.isInteger(userId) || userId <= 0) {
      return NextResponse.json({ ok: false, msg: "userId 无效" }, { status: 400 });
    }

    const rawPermissions = body?.permissions;
    if (!rawPermissions || typeof rawPermissions !== "object") {
      return NextResponse.json({ ok: false, msg: "permissions 无效" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, phone: true },
    });

    if (!user) {
      return NextResponse.json({ ok: false, msg: "用户不存在" }, { status: 404 });
    }

    await prisma.$transaction(
      USER_FEATURE_KEYS.map((featureKey) =>
        prisma.userFeaturePermission.upsert({
          where: {
            userId_featureKey: {
              userId,
              featureKey,
            },
          },
          create: {
            userId,
            featureKey,
            enabled: rawPermissions[featureKey] === true,
          },
          update: {
            enabled: rawPermissions[featureKey] === true,
          },
        })
      )
    );

    const savedRows = await prisma.userFeaturePermission.findMany({
      where: {
        userId,
        featureKey: { in: [...USER_FEATURE_KEYS] },
      },
      select: {
        featureKey: true,
        enabled: true,
        updatedAt: true,
      },
    });

    const permissions = createDefaultPermissionMap();
    let updatedAt: string | null = null;

    for (const item of savedRows) {
      if (isSupportedUserFeatureKey(item.featureKey)) {
        permissions[item.featureKey] = item.enabled === true;
      }
      const currentUpdatedAt = toIsoOrNull(item.updatedAt);
      if (currentUpdatedAt && (!updatedAt || currentUpdatedAt > updatedAt)) {
        updatedAt = currentUpdatedAt;
      }
    }

    return NextResponse.json({
      ok: true,
      msg: "保存成功",
      row: {
        userId,
        phone: user.phone,
        permissions,
        updatedAt,
      },
    });
  } catch (error) {
    console.error("保存前台用户权限失败:", error);
    return NextResponse.json(
      {
        ok: false,
        msg:
          process.env.NODE_ENV === "development"
            ? `保存前台用户权限失败：${error instanceof Error ? error.message : "unknown error"}`
            : "保存前台用户权限失败",
      },
      { status: 500 }
    );
  }
}
