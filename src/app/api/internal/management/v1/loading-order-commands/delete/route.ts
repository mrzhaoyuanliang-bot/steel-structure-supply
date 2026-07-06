import { NextRequest } from "next/server";
import { handleLoadingOrderCommandRoute } from "@/lib/internal-management-api/loading-order-command-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(req: NextRequest) {
  return handleLoadingOrderCommandRoute(req, "DELETE");
}
