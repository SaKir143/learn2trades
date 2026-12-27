import { createServer, type Server } from "node:http";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import argon2 from "argon2";
import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import {
  ContentType,
  LedgerEntryStatus,
  QrTopUpStatus,
  UserStatus,
  WalletDirection,
  WalletType,
} from "@prisma/client";
import { errorHandler } from "../middleware/error.js";
import { jobsRouter } from "../routes/jobs.js";
import { memberLibraryRouter } from "../routes/library.js";
import { adminWalletRouter, memberWalletRouter } from "../routes/wallets.js";
import {
  activatePackage,
  approveQrTopUp,
  findActivationTarget,
  getWalletSummary,
  listAdminQrTopUps,
  requestWithdrawal,
  releaseDueBonuses,
  submitQrTopUp,
  transferWithdrawToMain,
} from "./wallets.js";
import { prisma } from "../lib/prisma.js";

const runIntegration = process.env.RUN_MARIADB_WALLETS === "1";
const integrationSuite = runIntegration ? describe : describe.skip;

type TestMember = { id: string; userId: string };
type TestMembers = {
  sponsor: TestMember;
  payer: TestMember;
  recipientA: TestMember;
  recipientB: TestMember;
  racePayer: TestMember;
  raceRecipientA: TestMember;
  raceRecipientB: TestMember;
  bonusMember: TestMember;
  otherMember: TestMember;
};

integrationSuite("Part 6 wallets and activation on MariaDB 12.3", () => {
  let server: Server;
  let baseUrl: string;
  let adminToken = "";
  let memberToken = "";
  let adminId = "";
  let adminPassword = "";
  let originalStorageDirectory: string | undefined;
  let originalCronSecret: string | undefined;
  let cronSecret = "";
  const createdUsers: { id: string; userId: string }[] = [];
  const screenshotKeys: string[] = [];
  const temporaryDirectory = path.join(os.tmpdir(), `learn2trades-wallet-tests-${randomUUID()}`);
  let members: TestMembers;

  async function createMember(name: string, sponsorId?: string) {
    const suffix = randomInt(1, 9_999_999);
    const member = await prisma.user.create({
      data: {
        userId: `LT${String(suffix).padStart(7, "0")}`,
        fullName: name,
        email: `wallet-${randomUUID()}@gmail.com`,
        passwordHash: "wallet-integration-test",
        referralCode: `${randomBytes(3).toString("hex")}9`.slice(0, 7),
        status: UserStatus.INACTIVE,
        ...(sponsorId ? { sponsorId } : {}),
      },
      select: { id: true, userId: true },
    });
    createdUsers.push(member);
    return member;
  }

  async function fundMainWallet(userId: string, amountPaise: number) {
    const wallet = await prisma.wallet.upsert({
      where: { userId_type: { userId, type: WalletType.MAIN } },
      create: { userId, type: WalletType.MAIN },
      update: {},
    });
    await prisma.$transaction(async (transaction) => {
      await transaction.wallet.update({
        where: { id: wallet.id },
        data: { balancePaise: { increment: amountPaise } },
      });
      await transaction.walletTransaction.create({
        data: {
          walletId: wallet.id,
          direction: WalletDirection.CREDIT,
          amountPaise,
          type: "TEST_FUNDING",
          referenceType: "test_fixture",
          referenceId: randomUUID().replaceAll("-", "").slice(0, 30),
          idempotencyKey: `wallet-bonus-test-fund:${randomUUID()}`,
        },
      });
    });
  }

  async function createAssignedContent(type: ContentType, packageLevel: number) {
    const content = await prisma.contentItem.create({
      data: { type, title: `Bonus release ${type} fixture ${randomUUID()}` },
      select: { id: true },
    });
    const packageItem = await prisma.package.findUniqueOrThrow({
      where: { level: packageLevel },
      select: { id: true },
    });
    await prisma.packageContent.create({
      data: { packageId: packageItem.id, contentItemId: content.id },
    });
    return content.id;
  }

  function memberAccessHeaders(userId: string) {
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret) throw new Error("JWT_ACCESS_SECRET is required for library integration tests");
    const token = jwt.sign({ sub: userId, role: "member" }, secret);
    return { ...authHeaders(token, true), "Content-Type": "application/json" };
  }

  function requestLibraryConfirmation(userId: string, contentItemId: string, confirm: boolean) {
    return fetch(`${baseUrl}/api/library/${encodeURIComponent(contentItemId)}/access`, {
      method: "POST",
      headers: memberAccessHeaders(userId),
      body: JSON.stringify({ confirm }),
    });
  }

  async function createScreenshot() {
    const filePath = path.join(temporaryDirectory, `${randomUUID()}.png`);
    const image = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/Y5cAAAAASUVORK5CYII=",
      "base64",
    );
    await writeFile(filePath, image);
    return { path: filePath, originalname: "proof.png", mimetype: "image/png", size: image.length };
  }

  function authHeaders(token: string, csrf = false) {
    return {
      Cookie: `access_token=${token}; csrf_token=wallet-test-csrf`,
      ...(csrf ? { "X-CSRF-Token": "wallet-test-csrf" } : {}),
    };
  }

  async function uploadCompanyQr(input: {
    token: string;
    password: string;
    name?: string;
    upiId?: string;
    bytes?: Buffer;
    fileName?: string;
    mimeType?: string;
  }) {
    const form = new FormData();
    form.set("payeeName", input.name ?? "Learn 2 Trades");
    form.set("upiId", input.upiId ?? "company-test@upi");
    form.set("password", input.password);
    const imageBytes =
      input.bytes ??
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/Y5cAAAAASUVORK5CYII=",
        "base64",
      );
    form.set(
      "qrImage",
      new Blob([Uint8Array.from(imageBytes)], { type: input.mimeType ?? "image/png" }),
      input.fileName ?? "company.png",
    );
    return fetch(`${baseUrl}/api/admin/wallets/company-qr`, {
      method: "POST",
      headers: authHeaders(input.token, true),
      body: form,
    });
  }

  async function submitTopUpRequest(utr: string, token = memberToken) {
    const form = new FormData();
    form.set("amountPaise", "100");
    form.set("utr", utr);
    form.set(
      "screenshot",
      new Blob(
        [
          Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/Y5cAAAAASUVORK5CYII=",
            "base64",
          ),
        ],
        { type: "image/png" },
      ),
      "proof.png",
    );
    return fetch(`${baseUrl}/api/wallets/qr-top-ups`, {
      method: "POST",
      headers: authHeaders(token, true),
      body: form,
    });
  }

  beforeAll(async () => {
    const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
    expect(["127.0.0.1", "localhost", "::1"]).toContain(databaseUrl.hostname);
    expect(databaseUrl.port).toBe("3307");
    const databaseName = databaseUrl.pathname.slice(1);
    expect(databaseName).toBe(process.env.WALLET_TEST_DATABASE);
    expect(databaseName).toMatch(/^learn2trades_wallet_test_\d+$/);
    const [target] = await prisma.$queryRaw<
      Array<{
        databaseName: string;
        serverVersion: string;
        serverPort: number;
        snapshotIsolation: unknown;
      }>
    >`SELECT DATABASE() AS databaseName, VERSION() AS serverVersion, @@port AS serverPort, @@innodb_snapshot_isolation AS snapshotIsolation`;
    expect(target.databaseName).toBe(process.env.WALLET_TEST_DATABASE);
    expect(target.serverVersion).toMatch(/^12\.3\./);
    expect(Number(target.serverPort)).toBe(3307);
    expect(["ON", "1", "TRUE"]).toContain(String(target.snapshotIsolation).toUpperCase());
    expect(await prisma.package.count()).toBe(4);
    await mkdir(temporaryDirectory, { recursive: true });
    originalStorageDirectory = process.env.QR_TOPUP_STORAGE_DIR;
    process.env.QR_TOPUP_STORAGE_DIR = path.join(temporaryDirectory, "private");
    originalCronSecret = process.env.CRON_SECRET;
    cronSecret = randomBytes(48).toString("hex");
    process.env.CRON_SECRET = cronSecret;

    adminPassword = "wallet-integration-passphrase";
    const passwordHash = await argon2.hash(adminPassword, {
      type: argon2.argon2id,
    });
    const admin = await prisma.admin.create({
      data: { name: "Wallet test admin", loginId: `walletadmin-${randomUUID()}`, passwordHash },
      select: { id: true },
    });
    adminId = admin.id;
    const sponsor = await createMember("Wallet test sponsor");
    const payer = await createMember("Wallet test payer");
    const recipientA = await createMember("Wallet recipient A", sponsor.id);
    const recipientB = await createMember("Wallet recipient B");
    const racePayer = await createMember("Wallet race payer");
    const raceRecipientA = await createMember("Wallet race recipient A");
    const raceRecipientB = await createMember("Wallet race recipient B");
    const bonusMember = await createMember("Wallet bonus member");
    const otherMember = await createMember("Wallet other member");
    members = {
      sponsor,
      payer,
      recipientA,
      recipientB,
      racePayer,
      raceRecipientA,
      raceRecipientB,
      bonusMember,
      otherMember,
    };

    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret || secret.length < 32)
      throw new Error("JWT_ACCESS_SECRET must be set for wallet tests");
    adminToken = jwt.sign({ sub: admin.id, role: "admin" }, secret);
    memberToken = jwt.sign({ sub: otherMember.id, role: "member" }, secret);

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use("/api/wallets", memberWalletRouter);
    app.use("/api/admin/wallets", adminWalletRouter);
    app.use("/api/library", memberLibraryRouter);
    app.use("/jobs", jobsRouter);
    app.use(errorHandler);
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Could not start wallet integration test server");
    }
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
    const privateDirectory =
      process.env.QR_TOPUP_STORAGE_DIR?.trim() ||
      path.join(os.tmpdir(), "learn2trades-private-topups");
    await Promise.all(
      screenshotKeys.map((key) => rm(path.join(privateDirectory, key), { force: true })),
    );
    await rm(temporaryDirectory, { recursive: true, force: true });
    if (originalStorageDirectory === undefined) delete process.env.QR_TOPUP_STORAGE_DIR;
    else process.env.QR_TOPUP_STORAGE_DIR = originalStorageDirectory;
    if (originalCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalCronSecret;
    await prisma.$disconnect();
  });

  it("requires a configured company QR and audits authenticated, password-confirmed uploads", async () => {
    const missingQrResponse = await fetch(`${baseUrl}/api/wallets/company-qr`, {
      headers: authHeaders(memberToken),
    });
    expect(missingQrResponse.status).toBe(200);
    expect(await missingQrResponse.json()).toBeNull();
    expect(
      (
        await fetch(`${baseUrl}/api/wallets/company-qr/image`, {
          headers: authHeaders(memberToken),
        })
      ).status,
    ).toBe(404);
    expect((await fetch(`${baseUrl}/api/wallets/company-qr/image`)).status).toBe(401);
    expect((await submitTopUpRequest("123456789012")).status).toBe(503);

    const memberUpload = await uploadCompanyQr({
      token: memberToken,
      password: adminPassword,
    });
    expect(memberUpload.status).toBe(403);

    const wrongPassword = await uploadCompanyQr({ token: adminToken, password: "wrong-password" });
    expect(wrongPassword.status).toBe(401);

    const wrongFileType = await uploadCompanyQr({
      token: adminToken,
      password: adminPassword,
      bytes: Buffer.from("not actually a PNG"),
    });
    expect(wrongFileType.status).toBe(400);

    const oversizedImage = await uploadCompanyQr({
      token: adminToken,
      password: adminPassword,
      bytes: Buffer.alloc(2 * 1024 * 1024 + 1, 0x41),
    });
    expect(oversizedImage.status).toBe(413);

    const initialUpload = await uploadCompanyQr({ token: adminToken, password: adminPassword });
    expect(initialUpload.status).toBe(201);
    const initial = (await initialUpload.json()) as { id: number; imageUrl: string };
    const firstHistory = await fetch(`${baseUrl}/api/admin/wallets/company-qr`, {
      headers: authHeaders(adminToken),
    });
    expect(await firstHistory.json()).toMatchObject([
      {
        id: initial.id,
        payeeName: "Learn 2 Trades",
        upiId: "company-test@upi",
        createdAt: expect.any(String),
        changedBy: { loginId: expect.stringContaining("walletadmin-") },
      },
    ]);

    const memberQrResponse = await fetch(`${baseUrl}/api/wallets/company-qr`, {
      headers: authHeaders(memberToken),
    });
    expect(await memberQrResponse.json()).toMatchObject({
      id: initial.id,
      imageUrl: "/wallets/company-qr/image",
      downloadName: expect.stringMatching(/^company-payment-qr-\d+\.png$/),
    });
    const memberImage = await fetch(`${baseUrl}/api/wallets/company-qr/image`, {
      headers: authHeaders(memberToken),
    });
    expect(memberImage.status).toBe(200);
    expect(memberImage.headers.get("cache-control")).toContain("no-store");
    expect(memberImage.headers.get("content-type")).toContain("image/png");
    expect(
      (
        await fetch(`${baseUrl}/api/admin/wallets/company-qr/${initial.id}/image`, {
          headers: authHeaders(memberToken),
        })
      ).status,
    ).toBe(403);

    for (const invalidUtr of ["12345678901", "1234567890123", "12345678901a"]) {
      expect((await submitTopUpRequest(invalidUtr)).status).toBe(400);
    }
    const apiUtr = String(randomInt(0, 1_000_000_000_000)).padStart(12, "0");
    const apiTopUp = await submitTopUpRequest(apiUtr);
    expect(apiTopUp.status).toBe(201);
    const apiTopUpResult = (await apiTopUp.json()) as { id: string };
    const apiTopUpRecord = await prisma.qrTopUp.findUniqueOrThrow({
      where: { id: apiTopUpResult.id },
      select: { screenshotKey: true },
    });
    screenshotKeys.push(apiTopUpRecord.screenshotKey);
    expect((await submitTopUpRequest(apiUtr)).status).toBe(409);

    const replacement = await uploadCompanyQr({
      token: adminToken,
      password: adminPassword,
      name: "Learn 2 Trades New",
      upiId: "new-company@upi",
    });
    expect(replacement.status).toBe(201);
    const replacementResult = (await replacement.json()) as { id: number };
    const historyResponse = await fetch(`${baseUrl}/api/admin/wallets/company-qr`, {
      headers: authHeaders(adminToken),
    });
    const history = (await historyResponse.json()) as { id: number }[];
    expect(history.map(({ id }) => id)).toEqual([replacementResult.id, initial.id]);
    const auditEntries = await prisma.auditLog.findMany({
      where: { entityType: "company_payment_qr", actorAdminId: adminId },
      select: { action: true, entityId: true, createdAt: true },
    });
    expect(auditEntries).toHaveLength(2);
    expect(auditEntries.every((entry) => entry.action === "company_payment_qr.replaced")).toBe(
      true,
    );
    expect(auditEntries.every((entry) => entry.createdAt instanceof Date)).toBe(true);
    expect(
      (
        await fetch(`${baseUrl}/api/admin/wallets/company-qr/${initial.id}/image`, {
          headers: authHeaders(adminToken),
        })
      ).status,
    ).toBe(200);
  });

  it("keeps top-ups private and idempotent and serializes wallet changes and activation", async () => {
    const [starter, intern] = await Promise.all([
      prisma.package.findUniqueOrThrow({ where: { level: 1 } }),
      prisma.package.findUniqueOrThrow({ where: { level: 2 } }),
    ]);

    const screenshot = await createScreenshot();
    const topUp = await submitQrTopUp({
      userId: members.payer.id,
      amountPaise: starter.pricePaise,
      utr: String(randomInt(0, 1_000_000_000_000)).padStart(12, "0"),
      screenshot,
    });
    const storedTopUp = await prisma.qrTopUp.findUniqueOrThrow({
      where: { id: topUp.id },
      select: { screenshotKey: true },
    });
    screenshotKeys.push(storedTopUp.screenshotKey);
    expect(storedTopUp.screenshotKey).toMatch(/^[\da-f-]{36}\.png$/);
    expect((await listAdminQrTopUps()).find(({ id }) => id === topUp.id)?.screenshotUrl).toBe(
      `/admin/wallets/qr-top-ups/${topUp.id}/screenshot`,
    );

    const duplicateScreenshot = await createScreenshot();
    await expect(
      submitQrTopUp({
        userId: members.otherMember.id,
        amountPaise: 100,
        utr: topUp.utr,
        screenshot: duplicateScreenshot,
      }),
    ).rejects.toMatchObject({ status: 409 });
    await rm(duplicateScreenshot.path, { force: true });
    await rm(screenshot.path, { force: true });

    const approvalReason = "Bank statement matched";
    const approvalResponse = await fetch(
      `${baseUrl}/api/admin/wallets/qr-top-ups/${topUp.id}/approve`,
      {
        method: "POST",
        headers: { ...authHeaders(adminToken, true), "Content-Type": "application/json" },
        body: JSON.stringify({ reason: approvalReason }),
      },
    );
    expect(approvalResponse.status).toBe(200);
    expect(await approvalResponse.json()).toMatchObject({ status: QrTopUpStatus.APPROVED });
    await expect(approveQrTopUp(topUp.id, adminId, approvalReason)).rejects.toMatchObject({
      status: 409,
    });
    expect((await prisma.qrTopUp.findUniqueOrThrow({ where: { id: topUp.id } })).reviewReason).toBe(
      approvalReason,
    );
    const payerMain = await prisma.wallet.findUniqueOrThrow({
      where: { userId_type: { userId: members.payer.id, type: WalletType.MAIN } },
    });
    expect(payerMain.balancePaise).toBe(starter.pricePaise);

    const duplicateUtrScreenshot = await createScreenshot();
    await prisma.wallet.upsert({
      where: { userId_type: { userId: members.otherMember.id, type: WalletType.MAIN } },
      create: { userId: members.otherMember.id, type: WalletType.MAIN },
      update: {},
    });
    await expect(
      submitQrTopUp({
        userId: members.otherMember.id,
        amountPaise: 101,
        utr: topUp.utr,
        screenshot: duplicateUtrScreenshot,
      }),
    ).rejects.toMatchObject({ status: 409 });
    await rm(duplicateUtrScreenshot.path, { force: true });

    const screenshotResponse = await fetch(
      `${baseUrl}/api/admin/wallets/qr-top-ups/${topUp.id}/screenshot`,
      { headers: authHeaders(adminToken) },
    );
    expect(screenshotResponse.status).toBe(200);
    expect(screenshotResponse.headers.get("cache-control")).toContain("no-store");
    expect(screenshotResponse.headers.get("content-type")).toContain("image/png");

    const otherSummaryResponse = await fetch(`${baseUrl}/api/wallets`, {
      headers: authHeaders(memberToken),
    });
    expect(otherSummaryResponse.status).toBe(200);
    const otherSummary = (await otherSummaryResponse.json()) as {
      topUps: { utr: string }[];
      wallets: { main: { balancePaise: number } };
    };
    expect(otherSummary.topUps.some(({ utr }) => utr === topUp.utr)).toBe(false);
    expect(otherSummary.wallets.main.balancePaise).toBe(0);
    expect(
      (await fetch(`${baseUrl}/api/admin/wallets`, { headers: authHeaders(memberToken) })).status,
    ).toBe(403);
    expect(
      (
        await fetch(`${baseUrl}/api/admin/wallets/qr-top-ups/${topUp.id}/screenshot`, {
          headers: authHeaders(memberToken),
        })
      ).status,
    ).toBe(403);

    const rejectedTopUp = await prisma.qrTopUp.create({
      data: {
        userId: members.otherMember.id,
        amountPaise: 1_000,
        utr: String(randomInt(0, 1_000_000_000_000)).padStart(12, "0"),
        screenshotKey: `${randomUUID()}.png`,
      },
    });
    const rejectResponse = await fetch(
      `${baseUrl}/api/admin/wallets/qr-top-ups/${rejectedTopUp.id}/reject`,
      {
        method: "POST",
        headers: { ...authHeaders(adminToken, true), "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "UTR not present in the bank statement" }),
      },
    );
    expect(rejectResponse.status).toBe(200);
    expect(await rejectResponse.json()).toMatchObject({
      status: QrTopUpStatus.REJECTED,
      rejectionReason: "UTR not present in the bank statement",
    });
    await expect(approveQrTopUp(rejectedTopUp.id, adminId, approvalReason)).rejects.toMatchObject({
      status: 409,
    });

    await expect(
      activatePackage(members.otherMember.id, members.recipientA.userId, randomUUID()),
    ).rejects.toMatchObject({ status: 409 });
    const purchaseKeys = [randomUUID(), randomUUID()];
    const purchaseAttempts = await Promise.allSettled([
      activatePackage(members.payer.id, members.recipientA.userId, purchaseKeys[0]),
      activatePackage(members.payer.id, members.recipientB.userId, purchaseKeys[1]),
    ]);
    expect(purchaseAttempts.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(purchaseAttempts.filter((result) => result.status === "rejected")).toHaveLength(1);
    const successfulPurchaseIndex = purchaseAttempts.findIndex(
      (result) => result.status === "fulfilled",
    );
    const successfulRecipient =
      successfulPurchaseIndex === 0 ? members.recipientA : members.recipientB;
    await expect(
      activatePackage(
        members.payer.id,
        successfulRecipient.userId,
        purchaseKeys[successfulPurchaseIndex],
      ),
    ).resolves.toMatchObject({
      replayed: true,
      package: { level: 1 },
      pricePaise: starter.pricePaise,
    });
    const firstActivation = await prisma.order.findFirstOrThrow({
      where: { payerId: members.payer.id },
      include: { package: { select: { level: true } } },
    });
    expect(firstActivation.package.level).toBe(1);
    expect(firstActivation.userId).not.toBe(members.payer.id);
    const activatedRecipient = createdUsers.find((user) => user.id === firstActivation.userId);
    expect(activatedRecipient).toBeDefined();
    const nextPackage = await findActivationTarget(activatedRecipient!.userId);
    expect(nextPackage.nextPackage.level).toBe(2);
    expect(firstActivation.refundEligibleUntil?.getTime()).toBeGreaterThan(Date.now());

    const secondTopUp = await prisma.qrTopUp.create({
      data: {
        userId: members.payer.id,
        amountPaise: intern.pricePaise,
        utr: `LEVEL2-${randomUUID()}`,
        screenshotKey: `${randomUUID()}.png`,
      },
    });
    await approveQrTopUp(secondTopUp.id, adminId, approvalReason);
    const secondActivation = await activatePackage(
      members.payer.id,
      activatedRecipient!.userId,
      randomUUID(),
    );
    expect(secondActivation.package.level).toBe(2);
    const closedEarlierOrder = await prisma.order.findUniqueOrThrow({
      where: { id: firstActivation.id },
    });
    expect(closedEarlierOrder.refundClosedAt).not.toBeNull();
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: activatedRecipient!.id } })).level,
    ).toBe(2);

    const raceTopUp = await prisma.qrTopUp.create({
      data: {
        userId: members.racePayer.id,
        amountPaise: starter.pricePaise,
        utr: `RACE-${randomUUID()}`,
        screenshotKey: `${randomUUID()}.png`,
      },
    });
    await approveQrTopUp(raceTopUp.id, adminId, approvalReason);
    const simultaneousPurchases = await Promise.allSettled([
      activatePackage(members.racePayer.id, members.raceRecipientA.userId, randomUUID()),
      activatePackage(members.racePayer.id, members.raceRecipientB.userId, randomUUID()),
    ]);
    expect(simultaneousPurchases.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(simultaneousPurchases.filter((result) => result.status === "rejected")).toHaveLength(1);

    const bonusSourceOrder = await prisma.order.create({
      data: {
        userId: members.bonusMember.id,
        packageId: starter.id,
        pricePaise: starter.pricePaise,
        gstRate: starter.gstRate,
      },
    });
    await prisma.ledgerEntry.create({
      data: {
        beneficiaryId: members.bonusMember.id,
        type: "PENDING_TEST_BONUS",
        amountPaise: 70_000,
        sourceOrderId: bonusSourceOrder.id,
        status: LedgerEntryStatus.PENDING,
      },
    });
    await expect(
      transferWithdrawToMain(members.bonusMember.id, 1, randomUUID()),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      requestWithdrawal(members.bonusMember.id, 50_000, randomUUID()),
    ).rejects.toMatchObject({ status: 409 });

    const bonusWallet = await prisma.wallet.upsert({
      where: { userId_type: { userId: members.bonusMember.id, type: WalletType.WITHDRAW } },
      create: { userId: members.bonusMember.id, type: WalletType.WITHDRAW },
      update: {},
    });
    await prisma.$transaction(async (transaction) => {
      await transaction.wallet.update({
        where: { id: bonusWallet.id },
        data: { balancePaise: { increment: 100_000 } },
      });
      await transaction.walletTransaction.create({
        data: {
          walletId: bonusWallet.id,
          direction: WalletDirection.CREDIT,
          amountPaise: 100_000,
          type: "AVAILABLE_BONUS_FIXTURE",
          referenceType: "test_fixture",
          referenceId: randomUUID().replaceAll("-", "").slice(0, 30),
          idempotencyKey: `wallet-test-credit:${randomUUID()}`,
        },
      });
    });
    const bonusSummary = await getWalletSummary(members.bonusMember.id);
    expect(bonusSummary.pendingBonusPaise).toBe(70_000);
    expect(bonusSummary.wallets.withdraw.balancePaise).toBe(100_000);
    await expect(
      requestWithdrawal(members.bonusMember.id, 49_900, randomUUID()),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      requestWithdrawal(members.bonusMember.id, 50_000, randomUUID()),
    ).resolves.toMatchObject({ amountPaise: 50_000, status: "requested" });

    const transferKeys = [randomUUID(), randomUUID()];
    const simultaneousTransfers = await Promise.allSettled([
      transferWithdrawToMain(members.bonusMember.id, 40_000, transferKeys[0]),
      transferWithdrawToMain(members.bonusMember.id, 40_000, transferKeys[1]),
    ]);
    expect(simultaneousTransfers.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(simultaneousTransfers.filter((result) => result.status === "rejected")).toHaveLength(1);
    const successfulTransferIndex = simultaneousTransfers.findIndex(
      (result) => result.status === "fulfilled",
    );
    await expect(
      transferWithdrawToMain(members.bonusMember.id, 40_000, transferKeys[successfulTransferIndex]),
    ).resolves.toMatchObject({ transferred: true });

    const wallets = await prisma.wallet.findMany({
      where: { userId: { in: createdUsers.map((user) => user.id) } },
      include: { transactions: true },
    });
    for (const wallet of wallets) {
      const reconciled = wallet.transactions.reduce(
        (balance, entry) =>
          balance +
          (entry.direction === WalletDirection.CREDIT ? entry.amountPaise : -entry.amountPaise),
        0,
      );
      expect(wallet.balancePaise).toBeGreaterThanOrEqual(0);
      expect(wallet.balancePaise).toBe(reconciled);
    }
    const immutableEntry = await prisma.walletTransaction.findFirstOrThrow({
      where: { wallet: { userId: members.payer.id } },
    });
    await expect(
      prisma.walletTransaction.update({
        where: { id: immutableEntry.id },
        data: { type: "ALTERED_TEST_ENTRY" },
      }),
    ).rejects.toThrow("Wallet transactions cannot be changed");
    await expect(
      prisma.walletTransaction.delete({ where: { id: immutableEntry.id } }),
    ).rejects.toThrow("Wallet transactions cannot be deleted");
    expect(wallets.filter((wallet) => wallet.userId === members.bonusMember.id)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: WalletType.MAIN, balancePaise: 40_000 }),
        expect.objectContaining({ type: WalletType.WITHDRAW, balancePaise: 10_000 }),
      ]),
    );
  });

  it("checks each activation level against every sponsor level and pays the sponsor, not the payer", async () => {
    const packages = await prisma.package.findMany({ orderBy: { level: "asc" } });
    const sponsors = [];
    for (let sponsorLevel = 0; sponsorLevel <= 4; sponsorLevel += 1) {
      const sponsor = await createMember(`Bonus matrix sponsor ${sponsorLevel}`);
      sponsors.push(sponsor);
      await prisma.user.update({
        where: { id: sponsor.id },
        data: {
          level: sponsorLevel,
          status: sponsorLevel === 0 ? UserStatus.INACTIVE : UserStatus.ACTIVE,
        },
      });
    }

    for (const [sponsorLevel, sponsor] of sponsors.entries()) {
      for (const targetLevel of [1, 2, 3, 4]) {
        const recipient = await createMember(
          `Bonus matrix recipient ${sponsorLevel}-${targetLevel}`,
          sponsor.id,
        );
        await prisma.user.update({
          where: { id: recipient.id },
          data: {
            level: targetLevel - 1,
            status: targetLevel === 1 ? UserStatus.INACTIVE : UserStatus.ACTIVE,
          },
        });
        const payer = await createMember(`Bonus matrix payer ${sponsorLevel}-${targetLevel}`);
        const targetPackage = packages.find(({ level }) => level === targetLevel);
        if (!targetPackage) throw new Error(`Missing package level ${targetLevel}`);
        await fundMainWallet(payer.id, targetPackage.pricePaise);

        const activation = await activatePackage(payer.id, recipient.userId, randomUUID());
        const entries = await prisma.ledgerEntry.findMany({
          where: { sourceOrderId: activation.orderId },
          orderBy: { type: "asc" },
          select: { type: true, status: true, beneficiaryId: true, amountPaise: true },
        });
        const expectedTypes =
          targetLevel === 1
            ? ["STARTER"]
            : ["STARTER", ["", "INTERN", "EXPLORER", "MASTERY"][targetLevel - 1]!];
        expect(entries.map(({ type }) => type).sort()).toEqual(expectedTypes.sort());
        expect(entries.every(({ beneficiaryId }) => beneficiaryId === sponsor.id)).toBe(true);
        expect(entries.some(({ beneficiaryId }) => beneficiaryId === payer.id)).toBe(false);

        const amounts: Record<string, number> = {
          STARTER: 25_000,
          INTERN: 25_000,
          EXPLORER: 75_000,
          MASTERY: 225_000,
        };
        const thresholds: Record<string, number> = {
          STARTER: 1,
          INTERN: 2,
          EXPLORER: 3,
          MASTERY: 4,
        };
        for (const entry of entries) {
          const eligible = sponsorLevel >= 1 && sponsorLevel >= thresholds[entry.type]!;
          expect(entry.amountPaise).toBe(amounts[entry.type]);
          expect(entry.status).toBe(
            eligible ? LedgerEntryStatus.PENDING : LedgerEntryStatus.WASHED_OUT,
          );
        }
      }
    }
  });

  it("keeps washed-out bonuses unpaid after sponsor eligibility changes and treats self-referrals normally", async () => {
    const [starter, intern] = await Promise.all([
      prisma.package.findUniqueOrThrow({ where: { level: 1 } }),
      prisma.package.findUniqueOrThrow({ where: { level: 2 } }),
    ]);
    const inactiveSponsor = await createMember("Inactive bonus sponsor");
    const recipient = await createMember("Washed-out bonus recipient", inactiveSponsor.id);
    const payer = await createMember("Washed-out bonus payer");
    await fundMainWallet(payer.id, starter.pricePaise + intern.pricePaise);

    const firstActivation = await activatePackage(payer.id, recipient.userId, randomUUID());
    const firstBonus = await prisma.ledgerEntry.findFirstOrThrow({
      where: { sourceOrderId: firstActivation.orderId, type: "STARTER" },
    });
    expect(firstBonus.status).toBe(LedgerEntryStatus.WASHED_OUT);

    await prisma.user.update({
      where: { id: inactiveSponsor.id },
      data: { status: UserStatus.ACTIVE, level: 4 },
    });
    const secondActivation = await activatePackage(payer.id, recipient.userId, randomUUID());
    expect(
      await prisma.ledgerEntry.findMany({
        where: { sourceOrderId: secondActivation.orderId, beneficiaryId: inactiveSponsor.id },
        select: { type: true, status: true },
      }),
    ).toEqual(
      expect.arrayContaining([
        { type: "STARTER", status: LedgerEntryStatus.PENDING },
        { type: "INTERN", status: LedgerEntryStatus.PENDING },
      ]),
    );
    expect(
      (await prisma.ledgerEntry.findUniqueOrThrow({ where: { id: firstBonus.id } })).status,
    ).toBe(LedgerEntryStatus.WASHED_OUT);
    expect(
      await prisma.walletTransaction.count({
        where: { referenceType: "ledger_entry", referenceId: firstBonus.id },
      }),
    ).toBe(0);

    const selfReferral = await createMember("Self-referred bonus member");
    await prisma.user.update({
      where: { id: selfReferral.id },
      data: { sponsorId: selfReferral.id },
    });
    await fundMainWallet(selfReferral.id, starter.pricePaise);
    const selfActivation = await activatePackage(
      selfReferral.id,
      selfReferral.userId,
      randomUUID(),
    );
    await expect(
      prisma.ledgerEntry.findFirstOrThrow({
        where: {
          sourceOrderId: selfActivation.orderId,
          beneficiaryId: selfReferral.id,
          type: "STARTER",
          status: LedgerEntryStatus.PENDING,
        },
      }),
    ).resolves.toBeDefined();
  });

  it("releases bonuses only after 24 hours, excludes pending funds, and protects the idempotent cron", async () => {
    const starter = await prisma.package.findUniqueOrThrow({ where: { level: 1 } });
    const sponsor = await createMember("Timed bonus sponsor");
    await prisma.user.update({
      where: { id: sponsor.id },
      data: { level: 1, status: UserStatus.ACTIVE },
    });
    const recipient = await createMember("Timed bonus recipient", sponsor.id);
    const payer = await createMember("Timed bonus payer");
    const activationKey = randomUUID();
    await fundMainWallet(payer.id, starter.pricePaise);

    const activation = await activatePackage(payer.id, recipient.userId, activationKey);
    const replay = await activatePackage(payer.id, recipient.userId, activationKey);
    expect(replay).toMatchObject({ orderId: activation.orderId, replayed: true });
    const pending = await prisma.ledgerEntry.findFirstOrThrow({
      where: { sourceOrderId: activation.orderId, type: "STARTER" },
    });
    const order = await prisma.order.findUniqueOrThrow({ where: { id: activation.orderId } });
    expect(pending.status).toBe(LedgerEntryStatus.PENDING);
    expect(pending.availableAt).not.toBeNull();
    expect(pending.availableAt!.getTime()).toBeGreaterThanOrEqual(
      order.activatedAt!.getTime() + 24 * 60 * 60 * 1000,
    );
    expect(pending.availableAt!.getTime()).toBeLessThan(
      order.activatedAt!.getTime() + 24 * 60 * 60 * 1000 + 5_000,
    );

    const pendingSummary = await getWalletSummary(sponsor.id);
    expect(pendingSummary.pendingBonusPaise).toBe(25_000);
    expect(pendingSummary.availableBonusPaise).toBe(0);
    expect(pendingSummary.wallets.withdraw.balancePaise).toBe(0);
    expect(pendingSummary.bonusEntries).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: pending.id, status: "PENDING" })]),
    );
    await expect(requestWithdrawal(sponsor.id, 50_000, randomUUID())).rejects.toMatchObject({
      status: 409,
    });
    await expect(transferWithdrawToMain(sponsor.id, 1, randomUUID())).rejects.toMatchObject({
      status: 409,
    });
    await expect(activatePackage(sponsor.id, recipient.userId, randomUUID())).rejects.toMatchObject(
      {
        status: 409,
      },
    );

    await releaseDueBonuses(new Date(pending.availableAt!.getTime() - 1));
    expect((await prisma.ledgerEntry.findUniqueOrThrow({ where: { id: pending.id } })).status).toBe(
      LedgerEntryStatus.PENDING,
    );
    expect(
      await prisma.walletTransaction.count({
        where: { referenceType: "ledger_entry", referenceId: pending.id },
      }),
    ).toBe(0);
    expect(await releaseDueBonuses(pending.availableAt!)).toBe(1);
    expect(await releaseDueBonuses(new Date(Date.now() + 60_000))).toBe(0);
    expect(
      await prisma.walletTransaction.count({
        where: { referenceType: "ledger_entry", referenceId: pending.id },
      }),
    ).toBe(1);

    const cronSponsor = await createMember("Cron bonus sponsor");
    await prisma.user.update({
      where: { id: cronSponsor.id },
      data: { level: 1, status: UserStatus.ACTIVE },
    });
    const cronRecipient = await createMember("Cron bonus recipient", cronSponsor.id);
    const cronPayer = await createMember("Cron bonus payer");
    await fundMainWallet(cronPayer.id, starter.pricePaise);
    const cronActivation = await activatePackage(cronPayer.id, cronRecipient.userId, randomUUID());
    const cronBonus = await prisma.ledgerEntry.findFirstOrThrow({
      where: { sourceOrderId: cronActivation.orderId, type: "STARTER" },
    });
    const cronJob = await prisma.job.findUniqueOrThrow({
      where: { uniqueKey: `bonus:release:${cronBonus.id}` },
    });
    const past = new Date(Date.now() - 1_000);
    await prisma.ledgerEntry.update({
      where: { id: cronBonus.id },
      data: { availableAt: past },
    });
    await prisma.job.update({ where: { id: cronJob.id }, data: { runAt: past } });

    expect((await fetch(`${baseUrl}/jobs/release-bonuses`, { method: "POST" })).status).toBe(401);
    expect(
      (
        await fetch(`${baseUrl}/jobs/release-bonuses`, {
          method: "POST",
          headers: { Authorization: "Bearer invalid-cron-secret" },
        })
      ).status,
    ).toBe(401);
    const cronResponse = await fetch(`${baseUrl}/jobs/release-bonuses`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cronSecret}` },
    });
    expect(cronResponse.status).toBe(200);
    expect(await cronResponse.json()).toEqual({ released: 1 });
    const repeatedCronResponse = await fetch(`${baseUrl}/jobs/release-bonuses`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cronSecret}` },
    });
    expect(repeatedCronResponse.status).toBe(200);
    expect(await repeatedCronResponse.json()).toEqual({ released: 0 });
    expect(
      await prisma.walletTransaction.count({
        where: { referenceType: "ledger_entry", referenceId: cronBonus.id },
      }),
    ).toBe(1);
    const releasedSummary = await getWalletSummary(cronSponsor.id);
    expect(releasedSummary.availableBonusPaise).toBe(25_000);
    expect(releasedSummary.pendingBonusPaise).toBe(0);
    expect(releasedSummary.bonusEntries).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: cronBonus.id, status: "AVAILABLE" })]),
    );
  });

  it("does nothing when the warning is cancelled and releases only the confirmed package once", async () => {
    const starter = await prisma.package.findUniqueOrThrow({ where: { level: 1 } });
    const sponsor = await createMember("Confirmed access sponsor");
    await prisma.user.update({
      where: { id: sponsor.id },
      data: { level: 4, status: UserStatus.ACTIVE },
    });
    const recipientA = await createMember("Confirmed access member A", sponsor.id);
    const recipientB = await createMember("Confirmed access member B", sponsor.id);
    const payerA = await createMember("Confirmed access payer A");
    const payerB = await createMember("Confirmed access payer B");
    await Promise.all([
      fundMainWallet(payerA.id, starter.pricePaise),
      fundMainWallet(payerB.id, starter.pricePaise),
    ]);
    const [activationA, activationB] = await Promise.all([
      activatePackage(payerA.id, recipientA.userId, randomUUID()),
      activatePackage(payerB.id, recipientB.userId, randomUUID()),
    ]);
    const ebookId = await createAssignedContent(ContentType.EBOOK, 1);

    const cancelled = await requestLibraryConfirmation(recipientA.id, ebookId, false);
    expect(cancelled.status).toBe(200);
    expect(await cancelled.json()).toMatchObject({ requiresConfirmation: true });
    expect(
      await prisma.order.findUniqueOrThrow({ where: { id: activationA.orderId } }),
    ).toMatchObject({ refundClosedAt: null });
    expect(
      await prisma.contentAccess.count({
        where: { userId: recipientA.id, orderId: activationA.orderId },
      }),
    ).toBe(0);
    const pendingBeforeConfirmation = await prisma.ledgerEntry.findMany({
      where: { sourceOrderId: activationA.orderId },
    });
    expect(pendingBeforeConfirmation).toHaveLength(1);
    expect(pendingBeforeConfirmation[0].status).toBe(LedgerEntryStatus.PENDING);
    expect(
      await prisma.walletTransaction.count({
        where: { referenceType: "ledger_entry", referenceId: pendingBeforeConfirmation[0].id },
      }),
    ).toBe(0);

    const [confirmA, confirmB] = await Promise.all([
      requestLibraryConfirmation(recipientA.id, ebookId, true),
      requestLibraryConfirmation(recipientA.id, ebookId, true),
    ]);
    expect(confirmA.status).toBe(200);
    expect(confirmB.status).toBe(200);
    expect(await confirmA.json()).toMatchObject({ requiresConfirmation: false });
    expect(await confirmB.json()).toMatchObject({ requiresConfirmation: false });
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: activationA.orderId } })).refundClosedAt,
    ).toBeInstanceOf(Date);
    expect(
      await prisma.contentAccess.count({
        where: { userId: recipientA.id, orderId: activationA.orderId },
      }),
    ).toBe(1);

    const [bonusA, bonusB] = await Promise.all([
      prisma.ledgerEntry.findMany({ where: { sourceOrderId: activationA.orderId } }),
      prisma.ledgerEntry.findMany({ where: { sourceOrderId: activationB.orderId } }),
    ]);
    expect(bonusA).toHaveLength(1);
    expect(bonusA[0].status).toBe(LedgerEntryStatus.AVAILABLE);
    expect(bonusB).toHaveLength(1);
    expect(bonusB[0].status).toBe(LedgerEntryStatus.PENDING);
    expect(
      await prisma.walletTransaction.count({
        where: { referenceType: "ledger_entry", referenceId: bonusA[0].id },
      }),
    ).toBe(1);
  });

  it("releases a package bonus on confirmed first video access", async () => {
    const starter = await prisma.package.findUniqueOrThrow({ where: { level: 1 } });
    const sponsor = await createMember("Video access sponsor");
    await prisma.user.update({
      where: { id: sponsor.id },
      data: { level: 2, status: UserStatus.ACTIVE },
    });
    const recipient = await createMember("Video access member", sponsor.id);
    const payer = await createMember("Video access payer");
    await fundMainWallet(payer.id, starter.pricePaise);
    const activation = await activatePackage(payer.id, recipient.userId, randomUUID());
    const videoId = await createAssignedContent(ContentType.VIDEO, 1);

    const response = await requestLibraryConfirmation(recipient.id, videoId, true);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      requiresConfirmation: false,
      link: expect.stringContaining(`/videos/${videoId}?token=`),
    });
    const bonus = await prisma.ledgerEntry.findFirstOrThrow({
      where: { sourceOrderId: activation.orderId, type: "STARTER" },
    });
    expect(bonus.status).toBe(LedgerEntryStatus.AVAILABLE);
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: activation.orderId } })).refundClosedAt,
    ).toBeInstanceOf(Date);
    expect(
      await prisma.walletTransaction.count({
        where: { referenceType: "ledger_entry", referenceId: bonus.id },
      }),
    ).toBe(1);
  });

  it("closes the prior refund right on upgrade and releases both bonuses from the upgraded order on access", async () => {
    const [starter, intern] = await Promise.all([
      prisma.package.findUniqueOrThrow({ where: { level: 1 } }),
      prisma.package.findUniqueOrThrow({ where: { level: 2 } }),
    ]);
    const sponsor = await createMember("Upgrade release sponsor");
    await prisma.user.update({
      where: { id: sponsor.id },
      data: { level: 4, status: UserStatus.ACTIVE },
    });
    const recipient = await createMember("Upgrade release member", sponsor.id);
    const payer = await createMember("Upgrade release payer");
    await fundMainWallet(payer.id, starter.pricePaise + intern.pricePaise);

    const starterActivation = await activatePackage(payer.id, recipient.userId, randomUUID());
    const starterBonus = await prisma.ledgerEntry.findFirstOrThrow({
      where: { sourceOrderId: starterActivation.orderId, type: "STARTER" },
    });
    const internActivation = await activatePackage(payer.id, recipient.userId, randomUUID());
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: starterActivation.orderId } }))
        .refundClosedAt,
    ).toBeInstanceOf(Date);
    expect(
      (await prisma.ledgerEntry.findUniqueOrThrow({ where: { id: starterBonus.id } })).status,
    ).toBe(LedgerEntryStatus.AVAILABLE);

    const upgradedBonuses = await prisma.ledgerEntry.findMany({
      where: { sourceOrderId: internActivation.orderId },
      orderBy: { type: "asc" },
    });
    expect(upgradedBonuses.map(({ type, status }) => [type, status])).toEqual([
      ["INTERN", LedgerEntryStatus.PENDING],
      ["STARTER", LedgerEntryStatus.PENDING],
    ]);
    const ebookId = await createAssignedContent(ContentType.EBOOK, 2);
    const accessResponse = await requestLibraryConfirmation(recipient.id, ebookId, true);
    expect(accessResponse.status).toBe(200);
    expect(await accessResponse.json()).toMatchObject({ requiresConfirmation: false });
    expect(
      await prisma.ledgerEntry.findMany({
        where: { sourceOrderId: internActivation.orderId },
        select: { type: true, status: true },
        orderBy: { type: "asc" },
      }),
    ).toEqual([
      { type: "INTERN", status: LedgerEntryStatus.AVAILABLE },
      { type: "STARTER", status: LedgerEntryStatus.AVAILABLE },
    ]);
    for (const bonus of [...upgradedBonuses, starterBonus]) {
      expect(
        await prisma.walletTransaction.count({
          where: { referenceType: "ledger_entry", referenceId: bonus.id },
        }),
      ).toBe(1);
    }
  });

  it("releases once when confirmed video access races with the due cron job", async () => {
    const starter = await prisma.package.findUniqueOrThrow({ where: { level: 1 } });
    const sponsor = await createMember("Racing release sponsor");
    await prisma.user.update({
      where: { id: sponsor.id },
      data: { level: 1, status: UserStatus.ACTIVE },
    });
    const recipient = await createMember("Racing release member", sponsor.id);
    const payer = await createMember("Racing release payer");
    await fundMainWallet(payer.id, starter.pricePaise);
    const activation = await activatePackage(payer.id, recipient.userId, randomUUID());
    const videoId = await createAssignedContent(ContentType.VIDEO, 1);
    const bonus = await prisma.ledgerEntry.findFirstOrThrow({
      where: { sourceOrderId: activation.orderId, type: "STARTER" },
    });
    const releaseJob = await prisma.job.findUniqueOrThrow({
      where: { uniqueKey: `bonus:release:${bonus.id}` },
    });
    const dueAt = new Date(Date.now() - 1_000);
    await prisma.ledgerEntry.update({ where: { id: bonus.id }, data: { availableAt: dueAt } });
    await prisma.job.update({ where: { id: releaseJob.id }, data: { runAt: dueAt } });

    const [accessResponse, cronResponse] = await Promise.all([
      requestLibraryConfirmation(recipient.id, videoId, true),
      fetch(`${baseUrl}/jobs/release-bonuses`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cronSecret}` },
      }),
    ]);
    expect(accessResponse.status).toBe(200);
    expect(cronResponse.status).toBe(200);
    expect(await cronResponse.json()).toMatchObject({ released: expect.any(Number) });
    expect((await prisma.ledgerEntry.findUniqueOrThrow({ where: { id: bonus.id } })).status).toBe(
      LedgerEntryStatus.AVAILABLE,
    );
    expect(
      await prisma.walletTransaction.count({
        where: { referenceType: "ledger_entry", referenceId: bonus.id },
      }),
    ).toBe(1);
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: activation.orderId } })).refundClosedAt,
    ).toBeInstanceOf(Date);
  });

  it("never releases washed-out bonuses when content access closes the refund right", async () => {
    const starter = await prisma.package.findUniqueOrThrow({ where: { level: 1 } });
    const inactiveSponsor = await createMember("Washed-out access sponsor");
    const recipient = await createMember("Washed-out access member", inactiveSponsor.id);
    const payer = await createMember("Washed-out access payer");
    await fundMainWallet(payer.id, starter.pricePaise);
    const activation = await activatePackage(payer.id, recipient.userId, randomUUID());
    const bonus = await prisma.ledgerEntry.findFirstOrThrow({
      where: { sourceOrderId: activation.orderId, type: "STARTER" },
    });
    expect(bonus.status).toBe(LedgerEntryStatus.WASHED_OUT);
    const ebookId = await createAssignedContent(ContentType.EBOOK, 1);

    const response = await requestLibraryConfirmation(recipient.id, ebookId, true);
    expect(response.status).toBe(200);
    expect((await prisma.ledgerEntry.findUniqueOrThrow({ where: { id: bonus.id } })).status).toBe(
      LedgerEntryStatus.WASHED_OUT,
    );
    expect(
      await prisma.walletTransaction.count({
        where: { referenceType: "ledger_entry", referenceId: bonus.id },
      }),
    ).toBe(0);
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: activation.orderId } })).refundClosedAt,
    ).toBeInstanceOf(Date);
  });

  it("never releases a cancelled bonus through content access or cron", async () => {
    const starter = await prisma.package.findUniqueOrThrow({ where: { level: 1 } });
    const sponsor = await createMember("Cancelled bonus sponsor");
    await prisma.user.update({
      where: { id: sponsor.id },
      data: { level: 4, status: UserStatus.ACTIVE },
    });
    const recipient = await createMember("Cancelled bonus member", sponsor.id);
    const payer = await createMember("Cancelled bonus payer");
    await fundMainWallet(payer.id, starter.pricePaise);
    const activation = await activatePackage(payer.id, recipient.userId, randomUUID());
    const bonus = await prisma.ledgerEntry.findFirstOrThrow({
      where: { sourceOrderId: activation.orderId, type: "STARTER" },
    });
    const releaseJob = await prisma.job.findUniqueOrThrow({
      where: { uniqueKey: `bonus:release:${bonus.id}` },
    });
    const past = new Date(Date.now() - 1_000);
    await prisma.ledgerEntry.update({
      where: { id: bonus.id },
      data: { status: LedgerEntryStatus.CANCELLED, availableAt: past },
    });
    await prisma.job.update({ where: { id: releaseJob.id }, data: { runAt: past } });
    const ebookId = await createAssignedContent(ContentType.EBOOK, 1);

    expect((await requestLibraryConfirmation(recipient.id, ebookId, true)).status).toBe(200);
    const cronResponse = await fetch(`${baseUrl}/jobs/release-bonuses`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cronSecret}` },
    });
    expect(cronResponse.status).toBe(200);
    expect((await prisma.ledgerEntry.findUniqueOrThrow({ where: { id: bonus.id } })).status).toBe(
      LedgerEntryStatus.CANCELLED,
    );
    expect(
      await prisma.walletTransaction.count({
        where: { referenceType: "ledger_entry", referenceId: bonus.id },
      }),
    ).toBe(0);
    expect((await prisma.job.findUniqueOrThrow({ where: { id: releaseJob.id } })).status).toBe(
      "COMPLETED",
    );
  });
});
