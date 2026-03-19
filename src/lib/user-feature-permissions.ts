import { prisma } from "@/lib/prisma";
import {
  createDefaultPermissionMap,
  isSupportedUserFeatureKey,
  USER_FEATURE_KEYS,
  type UserFeatureKey,
} from "@/lib/user-feature-permission-keys";

export async function getUserFeaturePermissionMap(
  userId: number,
  featureKeys: readonly UserFeatureKey[] = USER_FEATURE_KEYS
) {
  const rows = await prisma.userFeaturePermission.findMany({
    where: {
      userId,
      featureKey: { in: [...featureKeys] },
    },
    select: {
      featureKey: true,
      enabled: true,
      updatedAt: true,
    },
  });

  const permissions = createDefaultPermissionMap();
  let latestUpdatedAt: Date | null = null;

  for (const row of rows) {
    if (isSupportedUserFeatureKey(row.featureKey)) {
      permissions[row.featureKey] = row.enabled;
    }
    if (!latestUpdatedAt || row.updatedAt > latestUpdatedAt) {
      latestUpdatedAt = row.updatedAt;
    }
  }

  return {
    permissions,
    latestUpdatedAt,
  };
}

export async function userHasFeaturePermission(userId: number, featureKey: UserFeatureKey) {
  const row = await prisma.userFeaturePermission.findUnique({
    where: {
      userId_featureKey: {
        userId,
        featureKey,
      },
    },
    select: {
      enabled: true,
    },
  });

  return row?.enabled === true;
}
