import { NextRequest } from "next/server";
import { handleContractCommandRoute } from "@/lib/internal-management-api/contract-command-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(req: NextRequest) {
  return handleContractCommandRoute(req, "UPDATE_DRAFT");
}
