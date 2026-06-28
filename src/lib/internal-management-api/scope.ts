import { prisma } from "@/lib/prisma";
import type {
  InternalManagementRequestIdentity,
  InternalManagementScope,
} from "@/lib/internal-management-api/auth";
import type { UserFeatureKey } from "@/lib/user-feature-permission-keys";

type ScopeResult =
  | {
      ok: true;
      userIds: number[];
      scope: InternalManagementScope;
    }
  | {
      ok: false;
      status: 403;
      code: "FORBIDDEN_SCOPE" | "FEATURE_NOT_ENABLED";
      message: string;
    };

export async function resolveInternalManagementUserScope(
  identity: InternalManagementRequestIdentity,
  featureKey: UserFeatureKey
): Promise<ScopeResult> {
  if (identity.dataScope === "system") {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN_SCOPE",
      message: "系统级身份不能读取业务数据",
    };
  }

  if (identity.dataScope === "self") {
    if (!Number.isInteger(identity.websiteUserId) || identity.websiteUserId <= 0) {
      return {
        ok: false,
        status: 403,
        code: "FORBIDDEN_SCOPE",
        message: "网站用户映射无效",
      };
    }

    const permission = await prisma.userFeaturePermission.findUnique({
      where: {
        userId_featureKey: {
          userId: identity.websiteUserId,
          featureKey,
        },
      },
      select: {
        enabled: true,
        user: {
          select: { id: true },
        },
      },
    });

    if (!permission?.user?.id || permission.enabled !== true) {
      return {
        ok: false,
        status: 403,
        code: "FEATURE_NOT_ENABLED",
        message: "网站账号未开通合同管理权限",
      };
    }

    return {
      ok: true,
      userIds: [identity.websiteUserId],
      scope: identity.dataScope,
    };
  }

  if (identity.dataScope === "all" && identity.websiteUserId === 0) {
    const rows = await prisma.userFeaturePermission.findMany({
      where: {
        featureKey,
        enabled: true,
      },
      select: {
        userId: true,
      },
      orderBy: [{ userId: "asc" }],
    });

    return {
      ok: true,
      userIds: Array.from(
        new Set(
          rows
            .map((row) => Number(row.userId))
            .filter((userId) => Number.isInteger(userId) && userId > 0)
        )
      ),
      scope: identity.dataScope,
    };
  }

  return {
    ok: false,
    status: 403,
    code: "FORBIDDEN_SCOPE",
    message: "当前数据范围暂不支持",
  };
}

export function isUserIdInInternalScope(userId: number, allowedUserIds: number[]) {
  return allowedUserIds.includes(Number(userId));
}
