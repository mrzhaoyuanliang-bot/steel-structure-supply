// src/lib/delivery-order-status.ts

import type { DeliveryOrderStatus } from "@/types/delivery-order";

export function getDeliveryOrderStatusLabel(status: DeliveryOrderStatus) {
  if (status === "confirmed") return "已确认待发";
  if (status === "shipped") return "已发货";
  return "编辑中";
}
