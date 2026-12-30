import { prisma } from "../lib/prisma.js";
import { withTransaction } from "../lib/transaction.js";
import { isMatrixBonusEnabled } from "../config/environment.js";
import {
  buildMissingMatrixBonusBatches,
  countMatrixBonusProgress,
  syncMatrixBonusProgress,
  type MatrixBonusNode,
} from "./matrix-bonus-ledger.js";

const TIERS = [1, 2, 3, 4] as const;
const QUERY_BATCH_SIZE = 400;

type BackfillTierReport = {
  tier: number;
  treeNodes: number;
  progressRecords: number;
  existingBatches: number;
  plannedBatches: number;
  grossPaise: number;
  feePaise: number;
  netPaise: number;
};

async function readTierNodes(tier: number): Promise<MatrixBonusNode[]> {
  return prisma.matrixNode.findMany({
    where: { tier },
    orderBy: { sequenceNo: "asc" },
    select: { id: true, userId: true, parentId: true },
  });
}

async function readExistingBatches(tier: number, memberIds: string[]) {
  const batches: Array<{
    memberId: string;
    relativeLevel: number;
    batchNumber: number;
  }> = [];
  for (let offset = 0; offset < memberIds.length; offset += QUERY_BATCH_SIZE) {
    batches.push(
      ...(await prisma.matrixBonusBatch.findMany({
        where: { tier, memberId: { in: memberIds.slice(offset, offset + QUERY_BATCH_SIZE) } },
        select: { memberId: true, relativeLevel: true, batchNumber: true },
      })),
    );
  }
  return batches;
}

async function createTierPlan(tier: number): Promise<BackfillTierReport> {
  const nodes = await readTierNodes(tier);
  const progress = countMatrixBonusProgress(nodes);
  const memberIds = [...new Set(progress.map(({ memberId }) => memberId))];
  const existingBatches = await readExistingBatches(tier, memberIds);
  const missing = buildMissingMatrixBonusBatches(tier, progress, existingBatches);
  return {
    tier,
    treeNodes: nodes.length,
    progressRecords: progress.length,
    existingBatches: existingBatches.length,
    plannedBatches: missing.length,
    grossPaise: missing.reduce((total, batch) => total + batch.grossPaise, 0),
    feePaise: missing.reduce((total, batch) => total + batch.feePaise, 0),
    netPaise: missing.reduce((total, batch) => total + batch.netPaise, 0),
  };
}

export async function previewMatrixBonusBackfill() {
  const tiers = await Promise.all(TIERS.map((tier) => createTierPlan(tier)));
  return {
    dryRun: true,
    tiers,
    totals: tiers.reduce(
      (total, tier) => ({
        treeNodes: total.treeNodes + tier.treeNodes,
        existingBatches: total.existingBatches + tier.existingBatches,
        plannedBatches: total.plannedBatches + tier.plannedBatches,
        grossPaise: total.grossPaise + tier.grossPaise,
        feePaise: total.feePaise + tier.feePaise,
        netPaise: total.netPaise + tier.netPaise,
      }),
      {
        treeNodes: 0,
        existingBatches: 0,
        plannedBatches: 0,
        grossPaise: 0,
        feePaise: 0,
        netPaise: 0,
      },
    ),
  };
}

export async function applyMatrixBonusBackfill() {
  if (!isMatrixBonusEnabled(process.env)) {
    throw new Error("Set MATRIX_BONUS_ENABLED=true before applying matrix bonus backfill");
  }

  const tiers: BackfillTierReport[] = [];
  for (const tier of TIERS) {
    const report = await withTransaction(prisma, async (transaction) => {
      const roots = await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM matrix_nodes
        WHERE tier = ${tier} AND sequence_no = 1
        FOR UPDATE
      `;
      if (roots.length !== 1) {
        throw new Error(`Matrix tier ${tier} must have exactly one root before backfill`);
      }
      const nodes = await transaction.matrixNode.findMany({
        where: { tier },
        orderBy: { sequenceNo: "asc" },
        select: { id: true, userId: true, parentId: true },
      });
      const progress = countMatrixBonusProgress(nodes);
      const { payoutTotals } = await syncMatrixBonusProgress(
        transaction,
        tier,
        progress,
        "replace",
        true,
      );
      const existingBatches = await transaction.matrixBonusBatch.count({ where: { tier } });
      return {
        tier,
        treeNodes: nodes.length,
        progressRecords: progress.length,
        existingBatches,
        plannedBatches: payoutTotals.count,
        grossPaise: payoutTotals.grossPaise,
        feePaise: payoutTotals.feePaise,
        netPaise: payoutTotals.netPaise,
      };
    });
    tiers.push(report);
  }

  return {
    dryRun: false,
    tiers,
    totals: tiers.reduce(
      (total, tierReport) => ({
        treeNodes: total.treeNodes + tierReport.treeNodes,
        existingBatches: total.existingBatches + tierReport.existingBatches,
        plannedBatches: total.plannedBatches + tierReport.plannedBatches,
        grossPaise: total.grossPaise + tierReport.grossPaise,
        feePaise: total.feePaise + tierReport.feePaise,
        netPaise: total.netPaise + tierReport.netPaise,
      }),
      {
        treeNodes: 0,
        existingBatches: 0,
        plannedBatches: 0,
        grossPaise: 0,
        feePaise: 0,
        netPaise: 0,
      },
    ),
  };
}

export function assertSafeMatrixBonusBackfillDatabase(
  databaseUrl: string | undefined,
  nodeEnv: string | undefined,
) {
  if (nodeEnv === "production") {
    throw new Error("Matrix bonus backfill cannot run in production");
  }
  let target: URL;
  try {
    target = new URL(databaseUrl ?? "");
  } catch {
    throw new Error("Matrix bonus backfill requires a valid DATABASE_URL");
  }
  if (
    !["127.0.0.1", "localhost", "::1"].includes(target.hostname) ||
    target.port !== "3307" ||
    target.pathname !== "/learn2trades_test"
  ) {
    throw new Error("Matrix bonus backfill is restricted to local learn2trades_test on port 3307");
  }
}

export async function verifyMatrixBonusBackfillTarget() {
  const target = await prisma.$queryRaw<
    Array<{ databaseName: string; version: string; port: number }>
  >`SELECT DATABASE() AS databaseName, VERSION() AS version, @@port AS port`;
  const connection = target[0];
  if (
    connection?.databaseName !== "learn2trades_test" ||
    !String(connection.version).startsWith("12.3.") ||
    Number(connection.port) !== 3307
  ) {
    throw new Error("Backfill connection is not local MariaDB 12.3 learn2trades_test on port 3307");
  }
  return { databaseName: connection.databaseName, version: connection.version };
}
