import type { Prisma } from "@prisma/client";

export async function awardActivationBonus(
  _transaction: Prisma.TransactionClient,
  _input: {
    recipientSponsorId: string | null;
    activatedMemberId: string;
    orderId: string;
  },
): Promise<void> {
  // Part 8 defines the bonus rules and wallet credit behavior.
}
