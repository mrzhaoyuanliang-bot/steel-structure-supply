function maskPhone(value: string | null | undefined) {
  const text = String(value || "").trim();
  if (!text) return null;
  if (text.length <= 7) return `${text.slice(0, 2)}***${text.slice(-2)}`;
  return `${text.slice(0, 3)}****${text.slice(-4)}`;
}

export function serializeWebsiteUserCandidate(user: {
  id: number;
  phone: string | null;
  permissions: Array<{ featureKey: string; enabled: boolean }>;
}) {
  const permissionMap = new Map(
    user.permissions.map((permission) => [permission.featureKey, permission.enabled])
  );

  return {
    websiteUserId: user.id,
    phoneMasked: maskPhone(user.phone),
    permissions: {
      salesDocuments: permissionMap.get("sales.documents") === true,
      customerQuoteList: permissionMap.get("customer_quote_list") === true,
    },
  };
}
