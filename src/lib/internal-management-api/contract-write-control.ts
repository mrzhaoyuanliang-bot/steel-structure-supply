import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ContractWriteOwner } from "@/lib/internal-management-api/contract-write-access";

export class ContractWriteControlError extends Error {
  constructor(
    public readonly status: 400 | 404 | 409,
    public readonly code:
      | "INVALID_REQUEST"
      | "RESOURCE_NOT_FOUND"
      | "VERSION_CONFLICT"
      | "INVALID_WRITE_OWNER_TRANSITION",
    message: string
  ) {
    super(message);
    this.name = "ContractWriteControlError";
  }
}

const allowedTransitions: Record<ContractWriteOwner, ContractWriteOwner[]> = {
  WEBSITE: ["FROZEN"],
  FROZEN: ["WEBSITE", "MANAGEMENT"],
  MANAGEMENT: ["FROZEN"],
};

export function assertContractWriteOwnerTransition(
  previousOwner: ContractWriteOwner,
  nextOwner: ContractWriteOwner
) {
  if (!allowedTransitions[previousOwner].includes(nextOwner)) {
    throw new ContractWriteControlError(
      409,
      "INVALID_WRITE_OWNER_TRANSITION",
      `不允许从 ${previousOwner} 直接切换到 ${nextOwner}`
    );
  }
}

export async function switchContractWriteOwner(input: {
  websiteUserId: number;
  expectedVersion: number;
  nextOwner: ContractWriteOwner;
  changedByEmployeeId: string;
  reason: string;
}) {
  if (!Number.isInteger(input.websiteUserId) || input.websiteUserId <= 0) {
    throw new ContractWriteControlError(400, "INVALID_REQUEST", "网站账号无效");
  }
  if (!Number.isInteger(input.expectedVersion) || input.expectedVersion < 0) {
    throw new ContractWriteControlError(400, "INVALID_REQUEST", "写入控制版本无效");
  }
  if (!input.changedByEmployeeId.trim()) {
    throw new ContractWriteControlError(400, "INVALID_REQUEST", "变更员工不能为空");
  }
  if (!input.reason.trim()) {
    throw new ContractWriteControlError(400, "INVALID_REQUEST", "切换必须填写原因");
  }

  return prisma.$transaction(
    async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: input.websiteUserId },
        select: { id: true },
      });
      if (!user) {
        throw new ContractWriteControlError(404, "RESOURCE_NOT_FOUND", "网站账号不存在");
      }

      const current = await tx.contractWriteControl.findUnique({
        where: { websiteUserId: input.websiteUserId },
        select: { writeOwner: true, version: true },
      });
      const previousOwner = (current?.writeOwner || "WEBSITE") as ContractWriteOwner;
      const previousVersion = current?.version || 0;
      if (previousVersion !== input.expectedVersion) {
        throw new ContractWriteControlError(
          409,
          "VERSION_CONFLICT",
          "写入所有者状态已变化，请刷新后重试"
        );
      }
      assertContractWriteOwnerTransition(previousOwner, input.nextOwner);

      const nextVersion = previousVersion + 1;
      if (current) {
        const updated = await tx.contractWriteControl.updateMany({
          where: {
            websiteUserId: input.websiteUserId,
            version: previousVersion,
            writeOwner: previousOwner,
          },
          data: {
            writeOwner: input.nextOwner,
            version: nextVersion,
            reason: input.reason.trim(),
            changedByEmployeeId: input.changedByEmployeeId.trim(),
          },
        });
        if (updated.count !== 1) {
          throw new ContractWriteControlError(
            409,
            "VERSION_CONFLICT",
            "写入所有者状态已变化，请刷新后重试"
          );
        }
      } else {
        try {
          await tx.contractWriteControl.create({
            data: {
              websiteUserId: input.websiteUserId,
              writeOwner: input.nextOwner,
              version: nextVersion,
              reason: input.reason.trim(),
              changedByEmployeeId: input.changedByEmployeeId.trim(),
            },
          });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            throw new ContractWriteControlError(
              409,
              "VERSION_CONFLICT",
              "写入所有者状态已变化，请刷新后重试"
            );
          }
          throw error;
        }
      }

      await tx.contractWriteControlAudit.create({
        data: {
          websiteUserId: input.websiteUserId,
          previousWriteOwner: previousOwner,
          nextWriteOwner: input.nextOwner,
          previousVersion,
          nextVersion,
          changedByEmployeeId: input.changedByEmployeeId.trim(),
          reason: input.reason.trim(),
        },
      });

      return {
        websiteUserId: input.websiteUserId,
        previousOwner,
        writeOwner: input.nextOwner,
        previousVersion,
        version: nextVersion,
        reason: input.reason.trim(),
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}
