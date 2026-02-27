// 预留：如果以后要把复杂策略（地区、客户分级、库存联动）抽离到这里
// 目前主逻辑写在 /api/admin/ai-sales 内部即可跑
export function pickRegionByIP(_ip?: string): string {
  // TODO: 根据 IP/Geo 库识别地区
  void _ip;
  return "天津地区";
}

export function normalizeSpec(input?: string): string {
  if (!input) return "";
  return input.replace(/[＊xX×]/g, "×").trim();
}
