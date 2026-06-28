import { NextResponse } from "next/server";
import { nowBusinessIsoString } from "@/lib/date";

const API_VERSION = "v1";
const API_SOURCE = "gangxintong-website";

export function internalManagementSuccess<T>(requestId: string, data: T, status = 200) {
  return NextResponse.json(
    {
      ok: true,
      requestId,
      data,
      meta: {
        generatedAt: nowBusinessIsoString(),
        source: API_SOURCE,
        apiVersion: API_VERSION,
      },
    },
    {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        "X-GXT-Data-Generated-At": nowBusinessIsoString(),
      },
    }
  );
}

export function internalManagementFailure(params: {
  requestId: string | null;
  status: number;
  code: string;
  message: string;
}) {
  return NextResponse.json(
    {
      ok: false,
      requestId: params.requestId,
      error: {
        code: params.code,
        message: params.message,
        details: null,
      },
    },
    {
      status: params.status,
      headers: {
        "Cache-Control": "private, no-store",
      },
    }
  );
}
