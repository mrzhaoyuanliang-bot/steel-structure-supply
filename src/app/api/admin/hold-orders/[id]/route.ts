// src/app/api/admin/hold-orders/[id]/route.ts

export { GET } from "@/app/api/hold-orders/[id]/route";
export { DELETE } from "@/app/api/hold-orders/[id]/route";

import { PATCH } from "@/app/api/hold-orders/[id]/route";

export const PUT = PATCH;
