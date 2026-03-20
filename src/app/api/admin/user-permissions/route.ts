import { NextRequest, NextResponse } from "next/server";
import { getDB } from "@/lib/db";
import {
  createDefaultPermissionMap,
  isSupportedUserFeatureKey,
  USER_FEATURE_KEYS,
} from "@/lib/user-feature-permission-keys";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PermissionRow = {
  id: number;
  phone: string | null;
  role: string;
  featureKey: string | null;
  enabled: number | boolean | null;
  updatedAt: Date | string | null;
};

function normalizePhone(value: string | null) {
  return String(value || "").trim();
}

export async function GET(req: NextRequest) {
  try {
    const phone = normalizePhone(req.nextUrl.searchParams.get("phone"));
    const db = await getDB();
    const featurePlaceholders = USER_FEATURE_KEYS.map(() => "?").join(", ");
    const sql = `
      SELECT
        u.id,
        u.phone,
        u.role,
        p.featureKey,
        p.enabled,
        p.updatedAt
      FROM user u
      LEFT JOIN user_feature_permission p
        ON p.userId = u.id
       AND p.featureKey IN (${featurePlaceholders})
      ${phone ? "WHERE u.phone LIKE ?" : ""}
      ORDER BY u.id DESC
      LIMIT 400
    `;
    const params = phone
      ? [...USER_FEATURE_KEYS, `%${phone}%`]
      : [...USER_FEATURE_KEYS];
    const [rawRows] = await db.query(sql, params);

    const grouped = new Map<
      number,
      {
        userId: number;
        phone: string | null;
        role: string;
        permissions: ReturnType<typeof createDefaultPermissionMap>;
        updatedAt: string | null;
      }
    >();

    for (const item of rawRows as PermissionRow[]) {
      if (!grouped.has(item.id)) {
        grouped.set(item.id, {
          userId: item.id,
          phone: item.phone,
          role: item.role,
          permissions: createDefaultPermissionMap(),
          updatedAt: null,
        });
      }

      const target = grouped.get(item.id);
      if (!target) continue;

      if (item.featureKey && isSupportedUserFeatureKey(item.featureKey)) {
        target.permissions[item.featureKey] = item.enabled === true || Number(item.enabled) === 1;
      }

      if (item.updatedAt) {
        const updatedAt = new Date(item.updatedAt).toISOString();
        if (!target.updatedAt || updatedAt > target.updatedAt) {
          target.updatedAt = updatedAt;
        }
      }
    }

    return NextResponse.json({ ok: true, rows: Array.from(grouped.values()) });
  } catch (error) {
    console.error("获取前台用户权限失败:", error);
    return NextResponse.json({ ok: false, msg: "获取前台用户权限失败" }, { status: 500 });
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

    const db = await getDB();
    const [users] = await db.query("SELECT id, phone FROM user WHERE id = ? LIMIT 1", [userId]);
    const user = Array.isArray(users) ? (users[0] as { id: number; phone: string | null } | undefined) : undefined;

    if (!user) {
      return NextResponse.json({ ok: false, msg: "用户不存在" }, { status: 404 });
    }

    for (const featureKey of USER_FEATURE_KEYS) {
      await db.query(
        `
          INSERT INTO user_feature_permission (userId, featureKey, enabled, createdAt, updatedAt)
          VALUES (?, ?, ?, NOW(), NOW())
          ON DUPLICATE KEY UPDATE
            enabled = VALUES(enabled),
            updatedAt = NOW()
        `,
        [userId, featureKey, rawPermissions[featureKey] === true ? 1 : 0]
      );
    }

    const [savedRows] = await db.query(
      `
        SELECT featureKey, enabled, updatedAt
        FROM user_feature_permission
        WHERE userId = ?
          AND featureKey IN (${USER_FEATURE_KEYS.map(() => "?").join(", ")})
      `,
      [userId, ...USER_FEATURE_KEYS]
    );

    const permissions = createDefaultPermissionMap();
    let updatedAt: string | null = null;

    for (const item of savedRows as Array<{
      featureKey: string;
      enabled: number | boolean;
      updatedAt: Date | string;
    }>) {
      if (isSupportedUserFeatureKey(item.featureKey)) {
        permissions[item.featureKey] = item.enabled === true || Number(item.enabled) === 1;
      }
      const currentUpdatedAt = new Date(item.updatedAt).toISOString();
      if (!updatedAt || currentUpdatedAt > updatedAt) {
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
    return NextResponse.json({ ok: false, msg: "保存前台用户权限失败" }, { status: 500 });
  }
}
