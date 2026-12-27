import { UserStatus, type Prisma } from "@prisma/client";

export const REFERRAL_BONUS_TYPES = ["STARTER", "INTERN", "EXPLORER", "MASTERY"] as const;

const BONUS_TYPES_BY_LEVEL = new Map<
  number,
  { type: string; amountPaise: number; minimumSponsorLevel: number }[]
>([
  [1, [{ type: "STARTER", amountPaise: 25_000, minimumSponsorLevel: 0 }]],
  [
    2,
    [
      { type: "STARTER", amountPaise: 25_000, minimumSponsorLevel: 0 },
      { type: "INTERN", amountPaise: 25_000, minimumSponsorLevel: 2 },
    ],
  ],
  [
    3,
    [
      { type: "STARTER", amountPaise: 25_000, minimumSponsorLevel: 0 },
      { type: "EXPLORER", amountPaise: 75_000, minimumSponsorLevel: 3 },
    ],
  ],
  [
    4,
    [
      { type: "STARTER", amountPaise: 25_000, minimumSponsorLevel: 0 },
      { type: "MASTERY", amountPaise: 225_000, minimumSponsorLevel: 4 },
    ],
  ],
]);
const BONUS_RELEASE_DELAY_MS = 24 * 60 * 60 * 1000;

export async function awardActivationBonus(
  transaction: Prisma.TransactionClient,
  input: {
    recipientSponsorId: string | null;
    orderId: string;
  },
): Promise<void> {
  if (!input.recipientSponsorId) return;

  await transaction.$queryRaw`
    SELECT id FROM users WHERE id = ${input.recipientSponsorId} FOR UPDATE
  `;
  const [sponsor, order] = await Promise.all([
    transaction.user.findUnique({
      where: { id: input.recipientSponsorId },
      select: { id: true, level: true, status: true },
    }),
    transaction.order.findUnique({
      where: { id: input.orderId },
      select: { package: { select: { level: true } } },
    }),
  ]);
  if (!sponsor || !order) {
    throw new Error("Activation sponsor or order was not available for bonus evaluation");
  }

  const bonuses = BONUS_TYPES_BY_LEVEL.get(order.package.level);
  if (!bonuses) {
    throw new Error(`Unsupported activation package level: ${order.package.level}`);
  }

  const now = new Date();
  const availableAt = new Date(now.getTime() + BONUS_RELEASE_DELAY_MS);
  for (const bonus of bonuses) {
    const eligible =
      sponsor.status === UserStatus.ACTIVE && sponsor.level >= bonus.minimumSponsorLevel;
    const entry = await transaction.ledgerEntry.create({
      data: {
        beneficiaryId: sponsor.id,
        type: bonus.type,
        amountPaise: bonus.amountPaise,
        sourceOrderId: input.orderId,
        status: eligible ? "PENDING" : "WASHED_OUT",
        availableAt: eligible ? availableAt : null,
      },
    });

    if (eligible) {
      await transaction.job.create({
        data: {
          type: "bonus.release",
          payload: { ledgerEntryId: entry.id },
          runAt: availableAt,
          uniqueKey: `bonus:release:${entry.id}`,
        },
      });
    }
  }
}
