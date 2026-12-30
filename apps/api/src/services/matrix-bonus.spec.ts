import {
  calculateMatrixBonusFee,
  getCompletedMatrixBonusBatches,
  getMatrixBonusLevel,
  getMatrixBonusPayout,
  getMatrixBonusPositionCount,
  MATRIX_BONUS_LEVELS,
} from "./matrix-bonus.js";
import {
  buildMissingMatrixBonusBatches,
  countMatrixBonusProgress,
  type MatrixBonusProgressCount,
} from "./matrix-bonus-ledger.js";

describe("matrix bonus rules", () => {
  it.each([
    [1, 1, 10_000],
    [1, 3, 30_000],
    [1, 6, 25_000],
    [1, 10, 187_500],
    [1, 15, 187_500],
    [2, 1, 20_000],
    [2, 3, 60_000],
    [2, 6, 50_000],
    [2, 10, 375_000],
    [2, 15, 375_000],
    [3, 1, 40_000],
    [3, 3, 120_000],
    [3, 6, 100_000],
    [3, 10, 750_000],
    [3, 15, 750_000],
    [4, 1, 100_000],
    [4, 3, 300_000],
    [4, 6, 250_000],
    [4, 10, 1_875_000],
    [4, 15, 1_875_000],
  ])("calculates tier %i, relative level %i gross payout", (tier, level, grossPaise) => {
    expect(getMatrixBonusPayout(tier, level)).toMatchObject({
      grossPaise,
      feePaise: Math.floor((grossPaise * 10 + 50) / 100),
      netPaise: grossPaise - Math.floor((grossPaise * 10 + 50) / 100),
    });
  });

  it.each([2, 4, 5, 16])("does not pay at relative level %i", (level) => {
    expect(getMatrixBonusLevel(level)).toBeNull();
    expect(getMatrixBonusPayout(1, level)).toBeNull();
  });

  it.each(MATRIX_BONUS_LEVELS)(
    "pays only complete level $relativeLevel batches and caps the level",
    (level) => {
      expect(getCompletedMatrixBonusBatches(level.batchSize - 1, level)).toBe(0);
      expect(getCompletedMatrixBonusBatches(level.batchSize, level)).toBe(1);
      expect(
        getCompletedMatrixBonusBatches(getMatrixBonusPositionCount(level.relativeLevel), level),
      ).toBe(level.batchesPerLevel);
    },
  );

  it.each([
    [1, 102_270_000],
    [2, 204_540_000],
    [3, 409_080_000],
    [4, 1_022_700_000],
  ])("calculates tier %i total gross across all levels", (tier, expectedTotalPaise) => {
    const total = MATRIX_BONUS_LEVELS.reduce(
      (sum, level) =>
        sum + getMatrixBonusPayout(tier, level.relativeLevel)!.grossPaise * level.batchesPerLevel,
      0,
    );
    expect(total).toBe(expectedTotalPaise);
  });

  it("rounds the 10% fee to the nearest paise", () => {
    expect(calculateMatrixBonusFee(104)).toBe(10);
    expect(calculateMatrixBonusFee(105)).toBe(11);
  });

  it("creates only missing completed batch records", () => {
    const progress: MatrixBonusProgressCount[] = [
      { nodeId: "node", memberId: "member", relativeLevel: 1, memberCount: 3 },
      { nodeId: "node", memberId: "member", relativeLevel: 3, memberCount: 3 },
      { nodeId: "node", memberId: "member", relativeLevel: 2, memberCount: 20 },
    ];
    const batches = buildMissingMatrixBonusBatches(1, progress, [
      { memberId: "member", relativeLevel: 1, batchNumber: 1 },
    ]);
    expect(batches).toHaveLength(0);
    expect(
      buildMissingMatrixBonusBatches(
        1,
        [{ nodeId: "node", memberId: "member", relativeLevel: 3, memberCount: 8 }],
        [],
      ).map(({ relativeLevel, batchNumber }) => ({ relativeLevel, batchNumber })),
    ).toEqual([
      { relativeLevel: 3, batchNumber: 1 },
      { relativeLevel: 3, batchNumber: 2 },
    ]);
  });

  it("counts a generated complete tree through relative level 15", () => {
    const nodes = Array.from({ length: 2 ** 16 - 1 }, (_, index) => ({
      id: `node-${index + 1}`,
      userId: `member-${index + 1}`,
      parentId: index === 0 ? null : `node-${Math.floor((index + 1) / 2)}`,
    }));
    const counts = countMatrixBonusProgress(nodes);
    const rootAtLevel15 = counts.find((row) => row.nodeId === "node-1" && row.relativeLevel === 15);
    expect(rootAtLevel15?.memberCount).toBe(2 ** 15);
    expect(
      counts.some((row) => row.nodeId === "node-1" && [2, 4, 5, 16].includes(row.relativeLevel)),
    ).toBe(false);
  });
});
