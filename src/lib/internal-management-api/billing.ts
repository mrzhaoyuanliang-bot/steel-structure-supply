import type {
  BillingRawSummary,
  CustomerBillSummary,
  SupplierBillSummary,
} from "@/lib/admin-billing";

function decimal(value: number | null | undefined) {
  if (value == null || !Number.isFinite(Number(value))) return "0.00";
  return Number(value).toFixed(2);
}

function summary(value: BillingRawSummary) {
  return {
    netProfit: decimal(value.netProfit),
    salesInvoiceRequiredAmount: decimal(value.salesInvoiceRequiredAmount),
    salesInvoiceIssuedAmount: decimal(value.salesInvoiceIssuedAmount),
    salesInvoiceGapAmount: decimal(value.salesInvoiceGapAmount),
    purchaseInvoiceRequiredAmount: decimal(value.purchaseInvoiceRequiredAmount),
    purchaseInvoiceReceivedAmount: decimal(value.purchaseInvoiceReceivedAmount),
    purchaseInvoiceGapAmount: decimal(value.purchaseInvoiceGapAmount),
  };
}

export function serializeCustomerBillingSummary(value: BillingRawSummary) {
  return summary(value);
}

export function serializeSupplierBillingSummary(value: BillingRawSummary) {
  return summary(value);
}

export function serializeCustomerBill(customer: CustomerBillSummary) {
  const profitReady =
    customer.contracts.length > 0 && customer.contracts.every((contract) => contract.profitReady);

  return {
    customerName: customer.customerName,
    ownerWebsiteUserIds: Array.from(
      new Set(customer.contracts.map((contract) => contract.ownerUserId))
    ).sort((a, b) => a - b),
    contractCount: customer.contractCount,
    receivableAmount: decimal(customer.receivableAmount),
    paidAmount: decimal(customer.paidAmount),
    unpaidAmount: decimal(customer.unpaidAmount),
    salesInvoiceRequiredAmount: decimal(customer.salesInvoiceRequiredAmount),
    salesInvoiceIssuedAmount: decimal(customer.salesInvoiceIssuedAmount),
    salesInvoiceGapAmount: decimal(customer.salesInvoiceUnissuedAmount),
    netProfit: profitReady ? decimal(customer.netProfit) : null,
    contracts: customer.contracts.map((contract) => ({
      contractId: contract.contractId,
      ownerWebsiteUserId: contract.ownerUserId,
      contractNo: contract.contractNo,
      receivableAmount: decimal(contract.receivableAmount),
      paidAmount: decimal(contract.paidAmount),
      unpaidAmount: decimal(contract.unpaidAmount),
      salesInvoiceRequiredAmount: decimal(contract.salesInvoiceRequiredAmount),
      salesInvoiceIssuedAmount: decimal(contract.salesInvoiceIssuedAmount),
      salesInvoiceGapAmount: decimal(contract.salesInvoiceUnissuedAmount),
      netProfit: contract.profitReady ? decimal(contract.netProfit) : null,
      profitReady: contract.profitReady,
      updatedAt: contract.updatedAt,
    })),
    invoiceRecords: [],
  };
}

export function serializeSupplierBill(supplier: SupplierBillSummary) {
  return {
    supplierName: supplier.supplierName,
    ownerWebsiteUserIds: Array.from(
      new Set(supplier.purchases.map((purchase) => purchase.ownerUserId))
    ).sort((a, b) => a - b),
    purchaseCount: supplier.purchaseCount,
    payableAmount: decimal(supplier.payableAmount),
    paidAmount: decimal(supplier.paidAmount),
    unpaidAmount: decimal(supplier.unpaidAmount),
    purchaseInvoiceRequiredAmount: decimal(supplier.purchaseInvoiceRequiredAmount),
    purchaseInvoiceReceivedAmount: decimal(supplier.purchaseInvoiceReceivedAmount),
    purchaseInvoiceGapAmount: decimal(supplier.purchaseInvoiceUnreceivedAmount),
    purchases: supplier.purchases.map((purchase) => ({
      purchaseOrderId: purchase.purchaseOrderId,
      ownerWebsiteUserId: purchase.ownerUserId,
      contractId: purchase.contractId,
      contractNo: purchase.contractNo,
      purchaseNo: purchase.purchaseNo,
      payableAmount: decimal(purchase.payableAmount),
      paidAmount: decimal(purchase.paidAmount),
      unpaidAmount: decimal(purchase.unpaidAmount),
      purchaseInvoiceRequiredAmount: decimal(purchase.purchaseInvoiceRequiredAmount),
      purchaseInvoiceReceivedAmount: decimal(purchase.purchaseInvoiceReceivedAmount),
      purchaseInvoiceGapAmount: decimal(purchase.purchaseInvoiceUnreceivedAmount),
      updatedAt: purchase.updatedAt,
    })),
    invoiceRecords: [],
  };
}
