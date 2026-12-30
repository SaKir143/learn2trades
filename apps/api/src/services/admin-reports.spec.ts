import { prisma } from "../lib/prisma.js";
import {
  csvEscape,
  formulaSafeCsv,
  listActivationHistory,
  listAdminLedger,
  listAdminMembers,
  listMemberIncome,
  listWashoutHistory,
} from "./admin-reports.js";

describe("admin report CSV protection", () => {
  it("prefixes formula-leading text", () => {
    expect(formulaSafeCsv("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(formulaSafeCsv("+123")).toBe("'+123");
    expect(formulaSafeCsv("-123")).toBe("'-123");
    expect(formulaSafeCsv("@SUM")).toBe("'@SUM");
  });

  it("escapes quoted CSV values", () => {
    expect(csvEscape('A "quoted" name')).toBe('"A ""quoted"" name"');
  });
});

describe("admin member package display", () => {
  afterEach(() => jest.restoreAllMocks());

  it("uses the current package level for the root instead of its latest activation order", async () => {
    const latestStarterActivation = new Date("2026-12-28T21:52:34.684Z");
    jest.spyOn(prisma.user, "findMany").mockResolvedValue([
      {
        id: "root-id",
        userId: "LT0000001",
        level: 4,
        status: "active",
        blockedAt: null,
        fullName: "Learn2Trades",
        mobile: null,
        email: "root@example.test",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        sponsor: null,
        referrals: [],
        orders: [
          {
            activatedAt: latestStarterActivation,
            package: { level: 1, name: "Starter" },
          },
        ],
      },
    ] as never);
    jest.spyOn(prisma.user, "count").mockResolvedValue(1);
    jest
      .spyOn(prisma.package, "findMany")
      .mockResolvedValue([{ level: 4, name: "Mastery" }] as never);

    const result = await listAdminMembers({});

    expect(result.rows[0].package).toEqual({ level: 4, name: "Mastery" });
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          orders: expect.objectContaining({
            where: { status: "paid", activatedAt: { not: null } },
          }),
        }),
      }),
    );
  });
});

describe("admin activation history", () => {
  afterEach(() => jest.restoreAllMocks());

  it("searches and paginates paid activation orders", async () => {
    const activatedAt = new Date("2026-12-29T08:00:00.000Z");
    const findOrders = jest.spyOn(prisma.order, "findMany").mockResolvedValue([
      {
        id: "activation-1",
        pricePaise: 400000,
        activatedAt,
        user: { fullName: "Test Member", userId: "LT0000002" },
        payer: { fullName: "Test Sponsor", userId: "LT0000001" },
        package: { name: "Mastery", level: 4 },
        payments: [{ gatewayReference: "PAY1234567890" }],
      },
    ] as never);
    jest.spyOn(prisma.order, "count").mockResolvedValue(21);

    const result = await listActivationHistory({
      search: " LT0000002 ",
      page: 2,
      pageSize: 10,
    });

    expect(findOrders).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
        where: expect.objectContaining({
          status: "paid",
          activatedAt: { not: null },
          OR: expect.arrayContaining([{ user: { userId: { contains: "LT0000002" } } }]),
        }),
      }),
    );
    expect(result).toMatchObject({
      page: 2,
      pageSize: 10,
      total: 21,
      totalPages: 3,
      rows: [
        {
          id: "activation-1",
          serial: 11,
          memberName: "Test Member",
          userId: "LT0000002",
          package: { name: "Mastery", level: 4 },
          amountPaise: 400000,
          activatedAt,
          activatedByName: "Test Sponsor",
          activatedById: "LT0000001",
          paymentReference: "PAY1234567890",
        },
      ],
    });
  });

  describe("admin member income", () => {
    afterEach(() => jest.restoreAllMocks());

    it("reports washed-out bonuses separately without counting them as income", async () => {
      jest.spyOn(prisma.user, "findMany").mockResolvedValue([
        {
          id: "member-id",
          fullName: "Test Member",
          userId: "LT0000002",
          wallets: [
            { id: "withdraw-wallet", type: "WITHDRAW", balancePaise: 80_000, transactions: [] },
          ],
          ledgerEntries: [
            {
              type: "STARTER",
              grossPaise: 25_000,
              feePaise: 2_500,
              netPaise: 22_500,
              amountPaise: 25_000,
              status: "AVAILABLE",
            },
            {
              type: "INTERN",
              grossPaise: 0,
              feePaise: 0,
              netPaise: 0,
              amountPaise: 25_000,
              status: "WASHED_OUT",
            },
          ],
          matrixBonusBatches: [],
        },
      ] as never);
      jest.spyOn(prisma.user, "count").mockResolvedValue(1);
      jest.spyOn(prisma.withdrawalRequest, "groupBy").mockResolvedValue([] as never);
      jest.spyOn(prisma.walletTransaction, "findMany").mockResolvedValue([]);

      const result = await listMemberIncome({});

      expect(result.rows[0]).toMatchObject({
        starter: 25_000,
        intern: 0,
        grossIncomePaise: 25_000,
        feePaise: 2_500,
        netIncomePaise: 22_500,
        withdrawBalancePaise: 80_000,
        washedOutPaise: 25_000,
      });
    });

    it("includes matrix batches in tier columns and income totals", async () => {
      jest.spyOn(prisma.user, "findMany").mockResolvedValue([
        {
          id: "matrix-member-id",
          fullName: "Matrix Member",
          userId: "LT0000003",
          wallets: [],
          ledgerEntries: [],
          matrixBonusBatches: [
            { tier: 1, grossPaise: 10_000, feePaise: 1_000, netPaise: 9_000 },
            { tier: 4, grossPaise: 100_000, feePaise: 10_000, netPaise: 90_000 },
          ],
        },
      ] as never);
      jest.spyOn(prisma.user, "count").mockResolvedValue(1);
      jest.spyOn(prisma.withdrawalRequest, "groupBy").mockResolvedValue([] as never);
      jest.spyOn(prisma.walletTransaction, "findMany").mockResolvedValue([]);

      const result = await listMemberIncome({});
      expect(result.rows[0]).toMatchObject({
        builder: 10_000,
        legacy: 100_000,
        grossIncomePaise: 110_000,
        feePaise: 11_000,
        netIncomePaise: 99_000,
      });
    });

    describe("admin ledger sources", () => {
      afterEach(() => jest.restoreAllMocks());

      it.each([
        { packageLevel: 1, ledgerType: "STARTER", expectedType: "REFERRAL_BONUS" },
        { packageLevel: 2, ledgerType: "STARTER", expectedType: "T2_UPGRADE" },
        { packageLevel: 3, ledgerType: "STARTER", expectedType: "T3_UPGRADE" },
        { packageLevel: 4, ledgerType: "STARTER", expectedType: "T4_UPGRADE" },
        { packageLevel: 2, ledgerType: "INTERN", expectedType: "REFERRAL_BONUS" },
      ])(
        "labels a %ledgerType% bonus from a level-$packageLevel activation as $expectedType",
        async ({ packageLevel, ledgerType, expectedType }) => {
          jest.spyOn(prisma.walletTransaction, "findMany").mockResolvedValue([
            {
              id: "wallet-tx-1",
              createdAt: new Date("2026-12-29T12:00:00.000Z"),
              direction: "CREDIT",
              amountPaise: 22_500,
              type: "REFERRAL_BONUS",
              referenceType: "ledger_entry",
              referenceId: "ledger-entry-1",
              wallet: { user: { fullName: "Bonus Recipient", userId: "LT0000002" } },
            },
          ] as never);
          jest.spyOn(prisma.walletTransaction, "count").mockResolvedValue(1);
          jest.spyOn(prisma.ledgerEntry, "findMany").mockResolvedValue([
            {
              id: "ledger-entry-1",
              type: ledgerType,
              sourceOrder: {
                package: { level: packageLevel },
                user: { fullName: "Referred Member", userId: "LT0000003" },
              },
            },
          ] as never);

          const result = await listAdminLedger("WITHDRAW", {});

          expect(result.rows[0]).toMatchObject({
            type: expectedType,
            from: "Referred Member (LT0000003)",
          });
        },
      );
    });

    describe("admin washout history", () => {
      afterEach(() => jest.restoreAllMocks());

      it("includes the source member whose activation produced the washed-out entry", async () => {
        jest.spyOn(prisma.ledgerEntry, "findMany").mockResolvedValue([
          {
            id: "washed-entry-1",
            createdAt: new Date("2026-12-29T12:00:00.000Z"),
            type: "INTERN",
            amountPaise: 25_000,
            status: "WASHED_OUT",
            beneficiary: { fullName: "Bonus Recipient", userId: "LT0000002" },
            sourceOrder: { user: { fullName: "Referred Member", userId: "LT0000003" } },
          },
        ] as never);
        jest.spyOn(prisma.ledgerEntry, "count").mockResolvedValue(1);

        const result = await listWashoutHistory({});

        expect(result.rows[0]).toMatchObject({
          name: "Bonus Recipient",
          from: "Referred Member (LT0000003)",
          type: "INTERN",
          amountPaise: 25_000,
        });
      });
    });
  });
});
