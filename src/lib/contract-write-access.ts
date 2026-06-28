import { Prisma } from "@prisma/client";

export type ContractWriteOwner = "WEBSITE" | "MANAGEMENT" | "FROZEN";

export class WebsiteContractWriteBlockedError extends Error {
  readonly status = 403;
  readonly code = "CONTRACT_WRITE_OWNER_MISMATCH";

  constructor(public readonly owner: ContractWriteOwner) {
    super(
      owner === "MANAGEMENT"
        ? "当前账号合同已迁移至经营管理系统，请在经营管理系统操作"
        : "当前账号合同写入已暂时冻结"
    );
    this.name = "WebsiteContractWriteBlockedError";
  }
}

function parseOwner(value: string | null | undefined): ContractWriteOwner {
  if (value === "MANAGEMENT" || value === "FROZEN") return value;
  return "WEBSITE";
}

export async function getContractWriteOwner(
  client: Pick<Prisma.TransactionClient, "contractWriteControl">,
  websiteUserId: number
) {
  const control = await client.contractWriteControl.findUnique({
    where: { websiteUserId },
    select: { writeOwner: true },
  });
  return parseOwner(control?.writeOwner);
}

export async function assertWebsiteContractWriteAllowed(
  client: Pick<Prisma.TransactionClient, "contractWriteControl">,
  websiteUserId: number
) {
  const owner = await getContractWriteOwner(client, websiteUserId);
  if (owner !== "WEBSITE") {
    throw new WebsiteContractWriteBlockedError(owner);
  }
  return owner;
}
