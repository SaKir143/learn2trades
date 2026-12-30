import { calculatePercentagePaise } from "./wallet-bonus.js";

export const MATRIX_BONUS_FEE_PERCENT = 10;

export const MATRIX_BONUS_LEVELS = [
  { relativeLevel: 1, batchSize: 2, batchesPerLevel: 1, builderGrossPaise: 10_000 },
  { relativeLevel: 3, batchSize: 4, batchesPerLevel: 2, builderGrossPaise: 30_000 },
  { relativeLevel: 6, batchSize: 8, batchesPerLevel: 8, builderGrossPaise: 25_000 },
  { relativeLevel: 10, batchSize: 32, batchesPerLevel: 32, builderGrossPaise: 187_500 },
  { relativeLevel: 15, batchSize: 64, batchesPerLevel: 512, builderGrossPaise: 187_500 },
] as const;

const TIER_MULTIPLIERS = [1, 2, 4, 10] as const;

export type MatrixBonusLevel = (typeof MATRIX_BONUS_LEVELS)[number];

export function getMatrixBonusLevel(relativeLevel: number): MatrixBonusLevel | null {
  return MATRIX_BONUS_LEVELS.find((level) => level.relativeLevel === relativeLevel) ?? null;
}

export function calculateMatrixBonusFee(grossPaise: number) {
  return calculatePercentagePaise(grossPaise, MATRIX_BONUS_FEE_PERCENT);
}

export function getMatrixBonusPayout(tier: number, relativeLevel: number) {
  const level = getMatrixBonusLevel(relativeLevel);
  const multiplier = TIER_MULTIPLIERS[tier - 1];
  if (!level || multiplier === undefined) return null;

  const grossPaise = level.builderGrossPaise * multiplier;
  const feePaise = calculateMatrixBonusFee(grossPaise);
  return { grossPaise, feePaise, netPaise: grossPaise - feePaise };
}

export function getCompletedMatrixBonusBatches(memberCount: number, level: MatrixBonusLevel) {
  if (!Number.isSafeInteger(memberCount) || memberCount < 0) {
    throw new Error("Matrix bonus member count must be a non-negative integer");
  }
  return Math.min(Math.floor(memberCount / level.batchSize), level.batchesPerLevel);
}

export function getMatrixBonusPositionCount(relativeLevel: number) {
  return 2 ** relativeLevel;
}
