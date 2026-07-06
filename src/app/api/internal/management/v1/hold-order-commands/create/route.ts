import { NextRequest } from "next/server";
import { handleHoldOrderCommandRoute } from "@/lib/internal-management-api/hold-order-command-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(req: NextRequest) {
  return handleHoldOrderCommandRoute(req, "CREATE");
}
