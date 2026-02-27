// src/lib/logistics.ts

/**
 * 1. 计算两点经纬度之间的距离 (Haversine 公式)
 * @returns 距离 (公里) —— 已乘路况系数（直线距离 -> 估算驾驶距离）
 */
export function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // 地球半径 (km)
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  // ✅ 路况系数：直线距离 -> 估算驾驶距离（通常 x1.3~1.4）
  return R * c * 1.35;
}

/**
 * 2. 估算每吨运费 (用于后台比价排序/推荐打分)
 * ⚠️ 这是“估算值”，不建议在前台直接以“运费”展示给客户
 * @param distanceKm 公里数
 * @returns 每吨运费 (元)
 */
export function estimateFreightPerTon(distanceKm: number): number {
  // 行业经验值：
  // 短途 (100km内): 起步价高，约 40-50元/吨
  // 长途: 约 0.4 - 0.6 元/吨/公里

  if (distanceKm <= 0) return 0;

  if (distanceKm < 100) {
    return 40; // 短途一口价估算
  }

  // 长途估算：每公里 0.45 元/吨
  return distanceKm * 0.45;
}

/* ============================================================
 * 3) 运费指数（前台展示用：只做“距离/运输难度”参考，不给到厂价）
 * - 输出：L1~L5
 * - 文案：明确“指数仅用于仓库选择参数，不代表实际运费/到厂价”
 * ============================================================ */

export type FreightIndexLevel = "L1" | "L2" | "L3" | "L4" | "L5";

export function getFreightIndex(distanceKm: number): {
  level: FreightIndexLevel;
  label: string;
  hint: string;
} {
  const km = Number(distanceKm);

  // 距离缺失：仍给一个最轻档，但提示未知
  if (!Number.isFinite(km) || km <= 0) {
    return { level: "L1", label: "L1", hint: "距离未知（仅供参考）" };
  }

  // ✅ 分档可后续按业务口径微调
  if (km <= 30) return { level: "L1", label: "L1", hint: "约 0–30km（近）" };
  if (km <= 60) return { level: "L2", label: "L2", hint: "约 30–60km" };
  if (km <= 120) return { level: "L3", label: "L3", hint: "约 60–120km" };
  if (km <= 200) return { level: "L4", label: "L4", hint: "约 120–200km" };
  return { level: "L5", label: "L5", hint: "约 200km+（远）" };
}
