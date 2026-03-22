export const USER_FEATURE_KEYS = [
  "favorites.copy_wechat",
  "favorites.export_pdf",
  "favorites.hold_order",
  "customer_quote_list",
] as const;

export type UserFeatureKey = (typeof USER_FEATURE_KEYS)[number];

export const USER_FEATURE_LABELS: Record<UserFeatureKey, string> = {
  "favorites.copy_wechat": "复制微信版",
  "favorites.export_pdf": "生产采购清单",
  "favorites.hold_order": "留货清单",
  customer_quote_list: "客户报价清单",
};

const userFeatureKeySet = new Set<string>(USER_FEATURE_KEYS);

export function isSupportedUserFeatureKey(value: string): value is UserFeatureKey {
  return userFeatureKeySet.has(value);
}

export function createDefaultPermissionMap(): Record<UserFeatureKey, boolean> {
  return {
    "favorites.copy_wechat": false,
    "favorites.export_pdf": false,
    "favorites.hold_order": false,
    customer_quote_list: false,
  };
}
