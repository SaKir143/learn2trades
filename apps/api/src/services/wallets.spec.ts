import { UserStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import {
  detectCompanyQrImageType,
  getAdminDashboard,
  percentagePaise,
  submitQrTopUp,
  validateTransferOrWithdrawalAmount,
  WalletError,
  type UploadedCompanyQr,
} from "./wallets.js";

describe("company payment QR validation", () => {
  it("rounds percentage fees in paise", () => {
    expect(percentagePaise(25_000, 10)).toBe(2_500);
    expect(percentagePaise(50_001, 5)).toBe(2_500);
  });

  it.each([
    [49_900, 400],
    [50_000, undefined],
    [75_000, 400],
    [100_000, undefined],
  ])("validates wallet amount %d", (amount, status) => {
    if (status) {
      expect(() => validateTransferOrWithdrawalAmount(amount)).toThrow(WalletError);
    } else {
      expect(() => validateTransferOrWithdrawalAmount(amount)).not.toThrow();
    }
  });
  it.each([
    ["company.png", "image/png", Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), "image/png"],
    ["company.jpg", "image/jpeg", Buffer.from([0xff, 0xd8, 0xff]), "image/jpeg"],
    ["company.webp", "image/webp", Buffer.from("RIFF0000WEBP", "ascii"), "image/webp"],
  ])("recognizes %s using its file signature", (name, mimetype, signature, contentType) => {
    const file = {
      path: "",
      originalname: name,
      mimetype,
      size: signature.length,
    } satisfies UploadedCompanyQr;
    expect(detectCompanyQrImageType(file, signature).contentType).toBe(contentType);
  });

  it("rejects a fake image whose declared type does not match its signature", () => {
    expect(() =>
      detectCompanyQrImageType(
        {
          path: "",
          originalname: "company.png",
          mimetype: "image/png",
          size: 12,
        },
        Buffer.from("not-an-image"),
      ),
    ).toThrow(new WalletError(400, "Company QR must be a valid PNG, JPEG, or WebP image"));
  });

  it("requires a 12 to 22 character alphanumeric payment reference", async () => {
    await expect(
      submitQrTopUp({
        userId: "test-user",
        amountPaise: 100,
        utr: "12345678901",
        screenshot: { path: "", originalname: "proof.png", mimetype: "image/png", size: 1 },
      }),
    ).rejects.toMatchObject({ status: 400, message: "Payment reference must contain 12 to 22 letters or digits" });
  });
});

describe("admin dashboard", () => {
  afterEach(() => jest.restoreAllMocks());

  it("counts all tier placements and returns pending review requests", async () => {
    jest
      .spyOn(prisma.user, "groupBy")
      .mockResolvedValue([{ status: UserStatus.ACTIVE, _count: { id: 1 } }] as never);
    const matrixNodeCounts = jest
      .spyOn(prisma.matrixNode, "groupBy")
      .mockResolvedValue([1, 2, 3, 4].map((tier) => ({ tier, _count: { id: 1 } })) as never);
    jest
      .spyOn(prisma.qrTopUp, "aggregate")
      .mockResolvedValue({ _sum: { amountPaise: null } } as never);
    jest
      .spyOn(prisma.withdrawalRequest, "aggregate")
      .mockResolvedValue({ _sum: { netPaise: null, amountPaise: null } } as never);
    jest
      .spyOn(prisma.ledgerEntry, "aggregate")
      .mockResolvedValue({ _sum: { amountPaise: null, feePaise: null } } as never);
    jest
      .spyOn(prisma.wallet, "aggregate")
      .mockResolvedValue({ _sum: { balancePaise: null } } as never);
    jest
      .spyOn(prisma.order, "aggregate")
      .mockResolvedValue({ _sum: { pricePaise: null } } as never);
    const pendingDeposits = jest.spyOn(prisma.qrTopUp, "findMany").mockResolvedValue([
      {
        id: "deposit-1",
        amountPaise: 25000,
        utr: "123456789012",
        createdAt: new Date("2026-12-29T08:00:00.000Z"),
        user: { userId: "LT0000002", fullName: "Deposit Member" },
      },
    ] as never);
    const pendingWithdrawals = jest.spyOn(prisma.withdrawalRequest, "findMany").mockResolvedValue([
      {
        id: "withdrawal-1",
        amountPaise: 50000,
        createdAt: new Date("2026-12-29T08:30:00.000Z"),
        user: { userId: "LT0000003", fullName: "Withdrawal Member" },
      },
    ] as never);
    const pendingRefunds = jest.spyOn(prisma.refund, "findMany").mockResolvedValue([
      {
        id: "refund-1",
        amountPaise: 9900,
        feePaise: 9900,
        createdAt: new Date("2026-12-29T09:00:00.000Z"),
        order: {
          package: { name: "Starter", level: 1 },
          user: { userId: "LT0000004", fullName: "Refund Member" },
        },
      },
    ] as never);

    const result = await getAdminDashboard();

    expect(result.tiers).toEqual({ tier1: 1, tier2: 1, tier3: 1, tier4: 1 });
    expect(matrixNodeCounts).toHaveBeenCalledWith({ by: ["tier"], _count: { id: true } });
    expect(result.pendingRequests).toEqual({
      withdrawals: expect.arrayContaining([expect.objectContaining({ id: "withdrawal-1" })]),
      deposits: expect.arrayContaining([expect.objectContaining({ id: "deposit-1" })]),
      refunds: expect.arrayContaining([expect.objectContaining({ id: "refund-1" })]),
    });
    expect(pendingDeposits).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: "PENDING" } }),
    );
    expect(pendingWithdrawals).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: "requested" } }),
    );
    expect(pendingRefunds).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: "requested" } }),
    );
  });
});
