import { NextRequest } from "next/server";
import { handleInventoryCommandRoute } from "@/lib/internal-management-api/inventory-command-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(req: NextRequest) {
  return handleInventoryCommandRoute(req, "REVERT_CONVERSION");
}
