import { NextRequest } from "next/server";
import { getCustomerBillingReport } from "@/lib/admin-billing";
import { listDeliveryOrdersByUser } from "@/lib/delivery-orders";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import {
  serializeInternalDeliveryOrder,
  serializeInternalPaymentRecord,
  serializeInternalSalesInvoicePrismaRecord,
  serializeInternalSalesInvoiceRecord,
  serializeInternalSettlementOrder,
  withOwnerWebsiteUserId,
} from "@/lib/internal-management-api/sales-chain";
import {
  internalManagementFailure,
  internalManagementSuccess,
} from "@/lib/internal-management-api/response";
import { resolveInternalManagementUserScope } from "@/lib/internal-management-api/scope";
import { listPaymentRecordsByUser } from "@/lib/payment-records";
import { listSettlementOrdersByUser } from "@/lib/settlement-orders";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SalesChainResource = "all" | "deliveries" | "settlements" | "payments" | "salesInvoices";

function positiveInt(value: string | null, fallback: number) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
}

function parseOptionalPositiveInt(value: string | null) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function parseResource(value: string | null): SalesChainResource | null {
  if (!value || value === "all") return "all";
  if (value === "deliveries" || value === "delivery") return "deliveries";
  if (value === "settlements" || value === "settlement") return "settlements";
  if (value === "payments" || value === "payment") return "payments";
  if (value === "salesInvoices" || value === "sales-invoices" || value === "invoices") {
    return "salesInvoices";
  }
  return null;
}

function paginate<T>(items: T[], page: number, pageSize: number) {
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    pagination: {
      page,
      pageSize,
      total: items.length,
      totalPages: Math.ceil(items.length / pageSize),
    },
  };
}

function timestamp(value: { updatedAt?: string | null; createdAt?: string | null }) {
  return Date.parse(value.updatedAt || value.createdAt || "") || 0;
}

function createdTimestamp(value: { createdAt?: string | null }) {
  return Date.parse(value.createdAt || "") || 0;
}

export async function GET(req: NextRequest) {
  const verification = verifyInternalManagementRequest({
    method: req.method,
    path: req.nextUrl.pathname,
    query: req.nextUrl.searchParams,
    headers: req.headers,
  });
  if (!("identity" in verification)) return internalManagementFailure(verification);

  const resource = parseResource(req.nextUrl.searchParams.get("resource"));
  if (!resource) {
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 400,
      code: "INVALID_REQUEST",
      message: "resource 参数无效",
    });
  }

  const scope = await resolveInternalManagementUserScope(verification.identity, "sales.documents");
  if (!("userIds" in scope)) {
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: scope.status,
      code: scope.code,
      message: scope.message,
    });
  }

  const page = positiveInt(req.nextUrl.searchParams.get("page"), 1);
  const pageSize = Math.min(50, positiveInt(req.nextUrl.searchParams.get("pageSize"), 20));
  const fetchPageSize = Math.min(100, page * pageSize);
  const keyword = req.nextUrl.searchParams.get("keyword");
  const status = req.nextUrl.searchParams.get("status");
  const contractId = parseOptionalPositiveInt(req.nextUrl.searchParams.get("contractId"));
  const deliveryOrderId = parseOptionalPositiveInt(req.nextUrl.searchParams.get("deliveryOrderId"));
  const settlementOrderId = parseOptionalPositiveInt(
    req.nextUrl.searchParams.get("settlementOrderId")
  );

  try {
    const data: Record<string, unknown> = {};

    if (resource === "all" || resource === "deliveries") {
      const results = await Promise.all(
        scope.userIds.map(async (userId) => {
          const result = await listDeliveryOrdersByUser(userId, {
            page: 1,
            pageSize: fetchPageSize,
            keyword,
            status,
          });
          return result.items
            .filter((item) => !contractId || item.contractOrderId === contractId)
            .map((item) => withOwnerWebsiteUserId(serializeInternalDeliveryOrder(item), userId));
        })
      );
      const items = results.flat().sort((left, right) => timestamp(right) - timestamp(left));
      data.deliveries = paginate(items, page, pageSize);
    }

    if (resource === "all" || resource === "settlements") {
      const results = await Promise.all(
        scope.userIds.map(async (userId) => {
          const result = await listSettlementOrdersByUser(userId, {
            page: 1,
            pageSize: fetchPageSize,
            keyword,
            status,
            deliveryOrderId,
          });
          return result.items
            .filter((item) => !contractId || item.contractId === contractId)
            .map((item) => withOwnerWebsiteUserId(serializeInternalSettlementOrder(item), userId));
        })
      );
      const items = results.flat().sort((left, right) => timestamp(right) - timestamp(left));
      data.settlements = paginate(items, page, pageSize);
    }

    if (resource === "all" || resource === "payments") {
      const results = await Promise.all(
        scope.userIds.map(async (userId) => {
          const result = await listPaymentRecordsByUser(userId, {
            page: 1,
            pageSize: fetchPageSize,
            keyword,
            contractId,
            settlementOrderId,
          });
          return result.items.map((item) =>
            withOwnerWebsiteUserId(serializeInternalPaymentRecord(item), userId)
          );
        })
      );
      const items = results.flat().sort((left, right) => timestamp(right) - timestamp(left));
      data.payments = paginate(items, page, pageSize);
    }

    if (resource === "all" || resource === "salesInvoices") {
      const items = contractId
        ? (
            await prisma.salesInvoiceRecord.findMany({
              where: {
                userId: { in: scope.userIds },
                contractId,
                status: "ISSUED",
                ...(keyword
                  ? {
                      OR: [
                        { customerName: { contains: keyword } },
                        { invoiceNo: { contains: keyword } },
                      ],
                    }
                  : {}),
              },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              take: fetchPageSize,
            })
          ).map(serializeInternalSalesInvoicePrismaRecord)
        : (await getCustomerBillingReport(scope.userIds)).customers
            .flatMap((customer) =>
              customer.invoiceRecords.map((record) =>
                serializeInternalSalesInvoiceRecord(customer, record)
              )
            )
            .filter((item) => {
              if (!keyword) return true;
              const search = keyword.toLowerCase();
              return (
                item.customerName.toLowerCase().includes(search) ||
                item.invoiceNo.toLowerCase().includes(search)
              );
            })
            .sort((left, right) => createdTimestamp(right) - createdTimestamp(left));
      data.salesInvoices = paginate(items, page, pageSize);
    }

    return internalManagementSuccess(verification.identity.requestId, data);
  } catch (error) {
    console.error("经营系统读取销售链失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "获取销售链数据失败",
    });
  }
}
