import { toBusinessIsoString } from "@/lib/date";

export type CustomerPartyCandidateRow = {
  name: string;
  contractCount: bigint | number;
  ownerWebsiteUserIds: string | null;
  latestUpdatedAt: Date | string;
};

export type SupplierPartyCandidateRow = {
  websiteSupplierId: number;
  name: string;
  shortName: string | null;
  purchaseCount: bigint | number;
  ownerWebsiteUserIds: string | null;
  latestUpdatedAt: Date | string;
};

function ownerIds(value: string | null) {
  return Array.from(
    new Set(
      String(value || "")
        .split(",")
        .map((item) => Number(item))
        .filter((item) => Number.isInteger(item) && item > 0)
    )
  ).sort((a, b) => a - b);
}

export function serializeCustomerPartyCandidate(row: CustomerPartyCandidateRow) {
  return {
    name: row.name,
    contractCount: Number(row.contractCount || 0),
    ownerWebsiteUserIds: ownerIds(row.ownerWebsiteUserIds),
    latestUpdatedAt: toBusinessIsoString(row.latestUpdatedAt),
  };
}

export function serializeSupplierPartyCandidate(row: SupplierPartyCandidateRow) {
  return {
    websiteSupplierId: Number(row.websiteSupplierId),
    name: row.name,
    shortName: row.shortName,
    purchaseCount: Number(row.purchaseCount || 0),
    ownerWebsiteUserIds: ownerIds(row.ownerWebsiteUserIds),
    latestUpdatedAt: toBusinessIsoString(row.latestUpdatedAt),
  };
}
