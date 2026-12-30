import { assertSafeMatrixBonusBackfillDatabase } from "./matrix-bonus-backfill.js";

describe("matrix bonus backfill database guard", () => {
  it("allows only local learn2trades_test on MariaDB test port outside production", () => {
    expect(() =>
      assertSafeMatrixBonusBackfillDatabase(
        "mysql://user:password@localhost:3307/learn2trades_test",
        "development",
      ),
    ).not.toThrow();
  });

  it.each([
    ["mysql://user:password@localhost:3307/learn2trades", "development"],
    ["mysql://user:password@example.com:3307/learn2trades_test", "development"],
    ["mysql://user:password@localhost:3306/learn2trades_test", "development"],
    ["mysql://user:password@localhost:3307/learn2trades_test", "production"],
  ])("refuses an unsafe target", (databaseUrl, nodeEnv) => {
    expect(() => assertSafeMatrixBonusBackfillDatabase(databaseUrl, nodeEnv)).toThrow();
  });
});
