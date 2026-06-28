import { toBusinessIsoString } from "@/lib/date";

export type ContractWriteOwner = "WEBSITE" | "MANAGEMENT" | "FROZEN";

type ContractWriteControlRow = {
  websiteUserId: number;
  writeOwner: string;
  version: number;
  reason: string | null;
  changedByEmployeeId: string | null;
  updatedAt: Date;
};

function parseWriteOwner(value: string): ContractWriteOwner {
  if (value === "WEBSITE" || value === "MANAGEMENT" || value === "FROZEN") {
    return value;
  }
  throw new Error(`不支持的合同写入所有者: ${value}`);
}

export function serializeContractWriteAccess(
  websiteUserId: number,
  control: ContractWriteControlRow | null
) {
  if (!control) {
    return {
      websiteUserId,
      writeOwner: "WEBSITE" as const,
      configured: false,
      version: null,
      reason: null,
      changedByEmployeeId: null,
      updatedAt: null,
    };
  }

  return {
    websiteUserId: control.websiteUserId,
    writeOwner: parseWriteOwner(control.writeOwner),
    configured: true,
    version: control.version,
    reason: control.reason,
    changedByEmployeeId: control.changedByEmployeeId,
    updatedAt: toBusinessIsoString(control.updatedAt),
  };
}
