import { randomUUID } from "node:crypto";
import { Prisma, WalletDirection, WalletType } from "@prisma/client";
import {
  getCompletedMatrixBonusBatches,
  getMatrixBonusLevel,
  getMatrixBonusPayout,
} from "./matrix-bonus.js";

const SQL_BATCH_SIZE = 1_000;

export type MatrixBonusProgressCount = {
  nodeId: string;
  memberId: string;
  relativeLevel: number;
  memberCount: number;
};

export type MatrixBonusNode = {
  id: string;
  userId: string;
  parentId: string | null;
};

export type MatrixBonusBatchDraft = {
  memberId: string;
  tier: number;
  relativeLevel: number;
  batchNumber: number;
  grossPaise: number;
  feePaise: number;
  netPaise: number;
};

type ExistingBatch = Pick<MatrixBonusBatchDraft, "memberId" | "relativeLevel" | "batchNumber">;

export function countMatrixBonusProgress(nodes: MatrixBonusNode[]): MatrixBonusProgressCount[] {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const counts = new Map<string, MatrixBonusProgressCount>();

  for (const descendant of nodes) {
    let ancestorId = descendant.parentId;
    for (let relativeLevel = 1; relativeLevel <= 15 && ancestorId; relativeLevel += 1) {
      const ancestor = nodesById.get(ancestorId);
      if (!ancestor) throw new Error(`Matrix parent ${ancestorId} was not found`);
      if (getMatrixBonusLevel(relativeLevel)) {
        const key = `${ancestor.id}:${relativeLevel}`;
        const current = counts.get(key);
        if (current) {
          current.memberCount += 1;
        } else {
          counts.set(key, {
            nodeId: ancestor.id,
            memberId: ancestor.userId,
            relativeLevel,
            memberCount: 1,
          });
        }
      }
      ancestorId = ancestor.parentId;
    }
  }

  return [...counts.values()];
}

export function buildMissingMatrixBonusBatches(
  tier: number,
  progress: MatrixBonusProgressCount[],
  existing: ExistingBatch[],
): MatrixBonusBatchDraft[] {
  const existingKeys = new Set(
    existing.map(
      ({ memberId, relativeLevel, batchNumber }) => `${memberId}:${relativeLevel}:${batchNumber}`,
    ),
  );
  const missing: MatrixBonusBatchDraft[] = [];

  for (const row of progress) {
    const level = getMatrixBonusLevel(row.relativeLevel);
    const payout = getMatrixBonusPayout(tier, row.relativeLevel);
    if (!level || !payout) continue;

    const completedBatches = getCompletedMatrixBonusBatches(row.memberCount, level);
    for (let batchNumber = 1; batchNumber <= completedBatches; batchNumber += 1) {
      const key = `${row.memberId}:${row.relativeLevel}:${batchNumber}`;
      if (existingKeys.has(key)) continue;
      missing.push({
        memberId: row.memberId,
        tier,
        relativeLevel: row.relativeLevel,
        batchNumber,
        ...payout,
      });
    }
  }

  return missing;
}

export async function recordMatrixBonusBatches(
  transaction: Prisma.TransactionClient,
  batches: MatrixBonusBatchDraft[],
) {
  if (batches.length === 0) return { count: 0, grossPaise: 0, feePaise: 0, netPaise: 0 };

  const rows = batches.map((batch) => ({
    id: randomUUID().replaceAll("-", "").slice(0, 30),
    ...batch,
  }));
  for (let offset = 0; offset < rows.length; offset += SQL_BATCH_SIZE) {
    const batch = rows.slice(offset, offset + SQL_BATCH_SIZE);
    const created = await transaction.matrixBonusBatch.createMany({ data: batch });
    if (created.count !== batch.length) {
      throw new Error("Not all matrix bonus batches were recorded");
    }
  }

  const batchesByMember = new Map<string, { netPaise: number }>();
  for (const batch of rows) {
    const memberBatches = batchesByMember.get(batch.memberId) ?? {
      netPaise: 0,
    };
    memberBatches.netPaise += batch.netPaise;
    batchesByMember.set(batch.memberId, memberBatches);
  }

  const memberIds = [...batchesByMember.keys()].sort();
  const walletsByMember = new Map<string, string>();
  for (let offset = 0; offset < memberIds.length; offset += SQL_BATCH_SIZE) {
    const memberIdBatch = memberIds.slice(offset, offset + SQL_BATCH_SIZE);
    await transaction.wallet.createMany({
      data: memberIdBatch.map((userId) => ({ userId, type: WalletType.WITHDRAW })),
      skipDuplicates: true,
    });
    const wallets = await transaction.wallet.findMany({
      where: { userId: { in: memberIdBatch }, type: WalletType.WITHDRAW },
      select: { id: true, userId: true },
    });
    for (const wallet of wallets) walletsByMember.set(wallet.userId, wallet.id);
  }

  const balanceChanges = rows.reduce((totals, batch) => {
    const walletId = walletsByMember.get(batch.memberId);
    if (!walletId) throw new Error(`Withdraw wallet for ${batch.memberId} was not recorded`);
    totals.set(walletId, (totals.get(walletId) ?? 0) + batch.netPaise);
    return totals;
  }, new Map<string, number>());
  const sortedBalanceChanges = [...balanceChanges].sort(([left], [right]) =>
    left.localeCompare(right),
  );
  for (let offset = 0; offset < sortedBalanceChanges.length; offset += SQL_BATCH_SIZE) {
    const changes = sortedBalanceChanges.slice(offset, offset + SQL_BATCH_SIZE);
    const branches = Prisma.join(
      changes.map(([walletId, amountPaise]) => {
        if (!Number.isSafeInteger(amountPaise)) {
          throw new Error(
            `Matrix bonus total for wallet ${walletId} exceeds the safe integer range`,
          );
        }
        return Prisma.sql`WHEN ${walletId} THEN ${amountPaise}`;
      }),
      " ",
    );
    const walletIds = changes.map(([walletId]) => walletId);
    await transaction.$executeRaw(Prisma.sql`
      UPDATE wallets
      SET balance_paise = balance_paise + CASE id ${branches} ELSE 0 END,
          updated_at = CURRENT_TIMESTAMP(3)
      WHERE id IN (${Prisma.join(walletIds)})
    `);
  }

  const walletTransactions = rows.map((batch) => {
    const walletId = walletsByMember.get(batch.memberId);
    if (!walletId) {
      throw new Error(`Withdraw wallet for ${batch.memberId} was not recorded`);
    }
    return {
      walletId,
      direction: WalletDirection.CREDIT,
      amountPaise: batch.netPaise,
      type: "MATRIX_BONUS",
      referenceType: "matrix_bonus_batch",
      referenceId: batch.id,
      idempotencyKey: `matrix-bonus:${batch.id}`,
    };
  });
  for (let offset = 0; offset < walletTransactions.length; offset += SQL_BATCH_SIZE) {
    await transaction.walletTransaction.createMany({
      data: walletTransactions.slice(offset, offset + SQL_BATCH_SIZE),
    });
  }

  return rows.reduce(
    (totals, batch) => ({
      count: totals.count + 1,
      grossPaise: totals.grossPaise + batch.grossPaise,
      feePaise: totals.feePaise + batch.feePaise,
      netPaise: totals.netPaise + batch.netPaise,
    }),
    { count: 0, grossPaise: 0, feePaise: 0, netPaise: 0 },
  );
}

export async function syncMatrixBonusProgress(
  transaction: Prisma.TransactionClient,
  tier: number,
  rows: MatrixBonusProgressCount[],
  mode: "increment" | "replace",
  issuePayouts: boolean,
) {
  for (let offset = 0; offset < rows.length; offset += SQL_BATCH_SIZE) {
    const batch = rows.slice(offset, offset + SQL_BATCH_SIZE);
    const values = Prisma.join(
      batch.map(
        (row) =>
          Prisma.sql`(${row.nodeId}, ${row.relativeLevel}, ${row.memberCount}, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3))`,
      ),
    );
    const updateCount =
      mode === "increment"
        ? Prisma.raw("member_count + VALUES(member_count)")
        : Prisma.raw("VALUES(member_count)");
    await transaction.$executeRaw(Prisma.sql`
      INSERT INTO matrix_bonus_progress
        (node_id, relative_level, member_count, created_at, updated_at)
      VALUES ${values}
      ON DUPLICATE KEY UPDATE
        member_count = ${updateCount},
        updated_at = CURRENT_TIMESTAMP(3)
    `);
  }

  const nodeIds = [...new Set(rows.map(({ nodeId }) => nodeId))];
  const memberByNodeId = new Map(rows.map(({ nodeId, memberId }) => [nodeId, memberId]));
  const progress: MatrixBonusProgressCount[] = [];
  for (let offset = 0; offset < nodeIds.length; offset += SQL_BATCH_SIZE) {
    const nodeIdBatch = nodeIds.slice(offset, offset + SQL_BATCH_SIZE);
    const stored = await transaction.matrixBonusProgress.findMany({
      where: {
        nodeId: { in: nodeIdBatch },
        relativeLevel: { in: [1, 3, 6, 10, 15] },
      },
      select: { nodeId: true, relativeLevel: true, memberCount: true },
    });
    progress.push(
      ...stored.map((row) => {
        const memberId = memberByNodeId.get(row.nodeId);
        if (!memberId) throw new Error(`Matrix member for node ${row.nodeId} was not found`);
        return { ...row, memberId };
      }),
    );
  }

  if (!issuePayouts || progress.length === 0) {
    return { progress, payoutTotals: { count: 0, grossPaise: 0, feePaise: 0, netPaise: 0 } };
  }

  const memberIds = [...new Set(progress.map(({ memberId }) => memberId))];
  const existingBatches: ExistingBatch[] = [];
  for (let offset = 0; offset < memberIds.length; offset += SQL_BATCH_SIZE) {
    const memberIdBatch = memberIds.slice(offset, offset + SQL_BATCH_SIZE);
    existingBatches.push(
      ...(await transaction.matrixBonusBatch.findMany({
        where: {
          tier,
          memberId: { in: memberIdBatch },
          relativeLevel: { in: [1, 3, 6, 10, 15] },
        },
        select: { memberId: true, relativeLevel: true, batchNumber: true },
      })),
    );
  }
  const missing = buildMissingMatrixBonusBatches(tier, progress, existingBatches);
  const payoutTotals = await recordMatrixBonusBatches(transaction, missing);
  return { progress, payoutTotals };
}
