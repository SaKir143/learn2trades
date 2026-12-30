import { createServer, type Server } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import { UserStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { jobsRouter } from "../routes/jobs.js";
import { memberRouter } from "../routes/member.js";
import { adminMatrixRouter, memberMatrixRouter } from "../routes/matrix.js";
import { getMatrixNodeChildren, getMatrixQueueHold, processMatrixPlacements } from "./matrix.js";
import { applyMatrixBonusBackfill, previewMatrixBonusBackfill } from "./matrix-bonus-backfill.js";

const runIntegration = process.env.RUN_MARIADB_MATRIX === "1";
const integrationSuite = runIntegration ? describe : describe.skip;

integrationSuite("Part 10 matrix placement and trees on MariaDB 12.3", () => {
  let server: Server;
  let baseUrl: string;
  let rootId = "";
  let adminToken = "";
  let createdUserSequence = 0;
  const packageIds = new Map<number, string>();
  const createdOrderIds: string[] = [];

  async function createMember(
    userId: string,
    sponsorId = rootId,
    level = 1,
  ): Promise<{ id: string; userId: string }> {
    const member = await prisma.user.create({
      data: {
        userId,
        fullName: `Matrix test ${userId}`,
        email: `matrix-${randomUUID()}@example.test`,
        passwordHash: "matrix-test-disabled",
        referralCode: `${randomUUID().replaceAll("-", "").slice(0, 6)}9`,
        sponsorId,
        level,
        status: UserStatus.ACTIVE,
      },
      select: { id: true, userId: true },
    });
    return member;
  }

  function nextUserId() {
    createdUserSequence += 1;
    return `LT${String(1_100_000 + createdUserSequence).padStart(7, "0")}`;
  }

  async function createActivation(input: {
    userId: string;
    tier: number;
    activatedAt: Date;
    refundEligibleUntil?: Date;
    refundClosedAt?: Date | null;
    status?: string;
  }) {
    const id = randomUUID().replaceAll("-", "").slice(0, 30);
    const packageId = packageIds.get(input.tier);
    if (!packageId) throw new Error(`Missing test package for tier ${input.tier}`);
    const order = await prisma.order.create({
      data: {
        id,
        userId: input.userId,
        packageId,
        pricePaise: [59_900, 119_900, 249_900, 599_900][input.tier - 1]!,
        refundFeePaise: 0,
        gstRate: 18,
        status: input.status ?? "paid",
        activatedAt: input.activatedAt,
        refundEligibleUntil:
          input.refundEligibleUntil ?? new Date(input.activatedAt.getTime() + 24 * 60 * 60 * 1000),
        refundClosedAt: input.refundClosedAt ?? null,
        createdAt: input.activatedAt,
        updatedAt: input.activatedAt,
      },
      select: { id: true },
    });
    createdOrderIds.push(order.id);
    return order.id;
  }

  async function addRefund(
    orderId: string,
    userId: string,
    status: string,
    createdAt = new Date(),
  ) {
    return prisma.refund.create({
      data: {
        id: randomUUID().replaceAll("-", "").slice(0, 30),
        orderId,
        openUserId: status === "requested" ? userId : null,
        amountPaise: 50_000,
        feePaise: 9_900,
        status,
        createdAt,
      },
    });
  }

  async function addToken(role: "member" | "admin", id: string) {
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret) throw new Error("JWT_ACCESS_SECRET must be set for matrix integration tests");
    return jwt.sign({ sub: id, role }, secret);
  }

  beforeAll(async () => {
    const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
    expect(["127.0.0.1", "localhost", "::1"]).toContain(databaseUrl.hostname);
    expect(databaseUrl.port).toBe("3307");
    expect(databaseUrl.pathname.slice(1)).toMatch(/(?:learn2trades_test|_test)$/);
    const target = await prisma.$queryRaw<
      Array<{ databaseName: string; serverVersion: string; serverPort: number }>
    >`SELECT DATABASE() AS databaseName, VERSION() AS serverVersion, @@port AS serverPort`;
    expect(target[0]?.databaseName).toMatch(/(?:learn2trades_test|_test)$/);
    expect(target[0]?.serverVersion).toContain("12.3");
    expect(Number(target[0]?.serverPort)).toBe(3307);

    process.env.JWT_ACCESS_SECRET ??= randomBytes(32).toString("hex");
    process.env.CRON_SECRET = randomBytes(32).toString("hex");

    for (const tier of [1, 2, 3, 4]) {
      const pkg = await prisma.package.create({
        data: {
          id: `matrix-test-package-${tier}`,
          level: tier,
          name: `Matrix Test ${tier}`,
          pricePaise: [59_900, 119_900, 249_900, 599_900][tier - 1]!,
          refundFeePaise: tier === 1 ? 9_900 : 0,
          gstRate: 18,
        },
        select: { id: true, level: true },
      });
      packageIds.set(pkg.level, pkg.id);
    }

    const root = await prisma.user.create({
      data: {
        userId: "LT0000001",
        fullName: "Learn2Trades",
        email: "matrix-root-test@example.test",
        passwordHash: "matrix-test-disabled",
        referralCode: `${randomUUID().replaceAll("-", "").slice(0, 6)}9`,
        level: 4,
        status: UserStatus.ACTIVE,
      },
      select: { id: true },
    });
    rootId = root.id;
    await prisma.matrixNode.createMany({
      data: [1, 2, 3, 4].map((tier) => ({
        id: `matrix-root-${tier}-${randomUUID().slice(0, 8)}`,
        tier,
        userId: root.id,
        sequenceNo: 1,
      })),
    });
    adminToken = await addToken("admin", "matrix-test-admin");

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use("/api/matrix", memberMatrixRouter);
    app.use("/api/member", memberRouter);
    app.use("/api/admin/matrix", adminMatrixRouter);
    app.use("/jobs", jobsRouter);
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Could not start the matrix integration test server");
    }
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
    await prisma.$disconnect();
  });

  it("credits tier bonuses once for concurrent placements and exposes member progress", async () => {
    const now = new Date();
    const parent = await createMember(nextUserId());
    const sibling = await createMember(nextUserId());
    await createActivation({ userId: parent.id, tier: 2, activatedAt: now });
    await createActivation({
      userId: sibling.id,
      tier: 2,
      activatedAt: new Date(now.getTime() + 1),
    });
    expect((await processMatrixPlacements(new Date(now.getTime() + 2))).placedByTier[2]).toBe(2);

    const firstChild = await createMember(nextUserId());
    const secondChild = await createMember(nextUserId());
    await prisma.user.update({ where: { id: secondChild.id }, data: { blockedAt: now } });
    await createActivation({
      userId: firstChild.id,
      tier: 2,
      activatedAt: new Date(now.getTime() + 3),
    });
    await createActivation({
      userId: secondChild.id,
      tier: 2,
      activatedAt: new Date(now.getTime() + 4),
    });
    const concurrent = await Promise.all([
      processMatrixPlacements(new Date(now.getTime() + 10)),
      processMatrixPlacements(new Date(now.getTime() + 10)),
    ]);
    expect(concurrent.reduce((total, result) => total + result.placedByTier[2]!, 0)).toBe(2);

    const parentBatches = await prisma.matrixBonusBatch.findMany({
      where: { memberId: parent.id, tier: 2, relativeLevel: 1 },
      select: { grossPaise: true, feePaise: true, netPaise: true },
    });
    expect(parentBatches).toEqual([{ grossPaise: 20_000, feePaise: 2_000, netPaise: 18_000 }]);
    expect(
      await prisma.matrixBonusBatch.count({
        where: { memberId: rootId, tier: 2, relativeLevel: 1 },
      }),
    ).toBe(1);
    const wallet = await prisma.wallet.findUnique({
      where: { userId_type: { userId: parent.id, type: "WITHDRAW" } },
      select: { id: true, balancePaise: true },
    });
    expect(wallet?.balancePaise).toBe(18_000);
    const walletTotals = await prisma.walletTransaction.groupBy({
      by: ["direction"],
      where: { walletId: wallet!.id },
      _sum: { amountPaise: true },
    });
    expect(wallet?.balancePaise).toBe(
      (walletTotals.find((row) => row.direction === "CREDIT")?._sum.amountPaise ?? 0) -
        (walletTotals.find((row) => row.direction === "DEBIT")?._sum.amountPaise ?? 0),
    );

    const memberToken = await addToken("member", parent.id);
    const progressResponse = await fetch(`${baseUrl}/api/member/matrix-bonuses/2`, {
      headers: { Cookie: `access_token=${memberToken}` },
    });
    expect(progressResponse.status).toBe(200);
    const progress = (await progressResponse.json()) as {
      totals: { grossPaise: number; feePaise: number; netPaise: number };
      levels: Array<{ relativeLevel: number; placedCount: number; completedBatches: number }>;
    };
    expect(progress.totals).toEqual({ grossPaise: 20_000, feePaise: 2_000, netPaise: 18_000 });
    expect(progress.levels.find((level) => level.relativeLevel === 1)).toMatchObject({
      placedCount: 2,
      completedBatches: 1,
    });
    const bonusSummaryResponse = await fetch(`${baseUrl}/api/member/bonuses`, {
      headers: { Cookie: `access_token=${memberToken}` },
    });
    expect(bonusSummaryResponse.status).toBe(200);
    expect(await bonusSummaryResponse.json()).toMatchObject({
      matrixByTier: { 2: { grossPaise: 20_000, feePaise: 2_000, netPaise: 18_000 } },
    });

    const walletBeforeRepeat = wallet?.balancePaise;
    const repeat = await processMatrixPlacements(new Date(now.getTime() + 20));
    expect(repeat.placedByTier[2]).toBe(0);
    expect(
      await prisma.matrixBonusBatch.count({
        where: { memberId: parent.id, tier: 2, relativeLevel: 1 },
      }),
    ).toBe(1);
    expect(
      (
        await prisma.wallet.findUnique({
          where: { userId_type: { userId: parent.id, type: "WITHDRAW" } },
          select: { balancePaise: true },
        })
      )?.balancePaise,
    ).toBe(walletBeforeRepeat);
  });

  it("backfills placement-only earnings once and is safe to rerun", async () => {
    const rootNode = await prisma.matrixNode.findUnique({
      where: { tier_userId: { tier: 3, userId: rootId } },
      select: { id: true },
    });
    if (!rootNode) throw new Error("Tier 3 company root is missing");
    const left = await createMember(nextUserId());
    const right = await createMember(nextUserId());
    await prisma.matrixNode.createMany({
      data: [
        {
          id: `backfill-left-${randomUUID().slice(0, 8)}`,
          tier: 3,
          userId: left.id,
          parentId: rootNode.id,
          side: "left",
          sequenceNo: 2,
        },
        {
          id: `backfill-right-${randomUUID().slice(0, 8)}`,
          tier: 3,
          userId: right.id,
          parentId: rootNode.id,
          side: "right",
          sequenceNo: 3,
        },
      ],
    });

    const dryRun = await previewMatrixBonusBackfill();
    expect(dryRun.dryRun).toBe(true);
    expect(dryRun.tiers.find((row) => row.tier === 3)).toMatchObject({
      plannedBatches: 1,
      grossPaise: 40_000,
      feePaise: 4_000,
      netPaise: 36_000,
    });
    const before = await prisma.wallet.findUnique({
      where: { userId_type: { userId: rootId, type: "WITHDRAW" } },
      select: { balancePaise: true },
    });

    const firstApply = await applyMatrixBonusBackfill();
    expect(firstApply.tiers.find((row) => row.tier === 3)?.plannedBatches).toBe(1);
    const afterFirstApply = await prisma.wallet.findUnique({
      where: { userId_type: { userId: rootId, type: "WITHDRAW" } },
      select: { balancePaise: true },
    });
    expect(afterFirstApply?.balancePaise).toBe((before?.balancePaise ?? 0) + 36_000);

    const secondApply = await applyMatrixBonusBackfill();
    expect(secondApply.tiers.every((row) => row.plannedBatches === 0)).toBe(true);
    const afterSecondApply = await prisma.wallet.findUnique({
      where: { userId_type: { userId: rootId, type: "WITHDRAW" } },
      select: { balancePaise: true },
    });
    expect(afterSecondApply?.balancePaise).toBe(afterFirstApply?.balancePaise);
    expect(
      await prisma.matrixBonusBatch.count({
        where: { memberId: rootId, tier: 3, relativeLevel: 1 },
      }),
    ).toBe(1);
  });

  it("places eligible tiers immediately, skips held Tier 1 members, and places Raja before Kumar", async () => {
    const now = new Date();
    const accepted = await createMember(nextUserId());
    const acceptedOrderId = await createActivation({
      userId: accepted.id,
      tier: 1,
      activatedAt: new Date(now.getTime() - 96 * 60 * 60 * 1000),
      status: "refunded",
    });
    await addRefund(acceptedOrderId, accepted.id, "completed");

    const pending = await createMember(nextUserId());
    const pendingOrderId = await createActivation({
      userId: pending.id,
      tier: 1,
      activatedAt: new Date(now.getTime() - 80 * 60 * 60 * 1000),
      refundEligibleUntil: new Date(now.getTime() - 60 * 60 * 1000),
    });
    const pendingRefund = await addRefund(pendingOrderId, pending.id, "requested");
    const waitingForSponsor = await createMember(nextUserId(), pending.id);
    await createActivation({
      userId: waitingForSponsor.id,
      tier: 1,
      activatedAt: new Date(now.getTime() - 70 * 60 * 60 * 1000),
      refundEligibleUntil: new Date(now.getTime() - 50 * 60 * 60 * 1000),
    });

    const windowMember = await createMember(nextUserId());
    await createActivation({
      userId: windowMember.id,
      tier: 1,
      activatedAt: new Date(now.getTime() - 23 * 60 * 60 * 1000),
      refundEligibleUntil: new Date(now.getTime() + 60 * 60 * 1000),
    });

    const earlyAccess = await createMember(nextUserId());
    await createActivation({
      userId: earlyAccess.id,
      tier: 1,
      activatedAt: new Date(now.getTime() - 60 * 60 * 1000),
      refundEligibleUntil: new Date(now.getTime() + 23 * 60 * 60 * 1000),
      refundClosedAt: new Date(now.getTime() - 30 * 60 * 1000),
    });

    const raja = await createMember(nextUserId());
    await prisma.user.update({ where: { id: raja.id }, data: { fullName: "Raja" } });
    await createActivation({
      userId: raja.id,
      tier: 1,
      activatedAt: new Date(now.getTime() - 48 * 60 * 60 * 1000),
      refundEligibleUntil: new Date(now.getTime() - 24 * 60 * 60 * 1000),
    });
    const kumar = await createMember(nextUserId(), raja.id);
    await prisma.user.update({ where: { id: kumar.id }, data: { fullName: "Kumar" } });
    await createActivation({
      userId: kumar.id,
      tier: 1,
      activatedAt: new Date(now.getTime() - 60 * 60 * 60 * 1000),
      refundClosedAt: new Date(now.getTime() - 30 * 60 * 60 * 1000),
    });

    const unplacedSponsor = await createMember(nextUserId(), rootId);
    const fallback = await createMember(nextUserId(), unplacedSponsor.id);
    await createActivation({
      userId: fallback.id,
      tier: 1,
      activatedAt: new Date(now.getTime() - 40 * 60 * 60 * 1000),
      refundEligibleUntil: new Date(now.getTime() - 20 * 60 * 60 * 1000),
    });

    const immediateTierMembers = new Map<number, { id: string; userId: string }>();
    for (const tier of [2, 3, 4]) {
      const member = await createMember(nextUserId(), rootId, tier);
      immediateTierMembers.set(tier, member);
      await createActivation({
        userId: member.id,
        tier,
        activatedAt: new Date(now.getTime() - 5 * 60 * 1000),
        refundEligibleUntil: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      });
    }

    const nextPositionByTier = new Map<number, number>();
    for (const tier of [2, 3, 4]) {
      const lastNode = await prisma.matrixNode.findFirst({
        where: { tier },
        orderBy: { sequenceNo: "desc" },
        select: { sequenceNo: true },
      });
      nextPositionByTier.set(tier, (lastNode?.sequenceNo ?? 0) + 1);
    }
    const firstRun = await processMatrixPlacements(now);
    expect(firstRun.placedByTier[1]).toBe(4);
    expect(firstRun.placedByTier[2]).toBe(1);
    expect(firstRun.placedByTier[3]).toBe(1);
    expect(firstRun.placedByTier[4]).toBe(1);
    expect(await getMatrixQueueHold(1, now)).toMatchObject({
      userId: pending.userId,
      reason: "pending_refund",
      refundId: pendingRefund.id,
    });
    expect(await getMatrixQueueHold(4, now)).toBeNull();
    const adminQueue = await fetch(`${baseUrl}/api/admin/matrix/1`, {
      headers: { Cookie: `access_token=${adminToken}` },
    });
    expect(adminQueue.status).toBe(200);
    expect(await adminQueue.json()).toMatchObject({
      queueHold: {
        userId: pending.userId,
        reason: "pending_refund",
        refundId: pendingRefund.id,
      },
    });
    expect(
      await prisma.matrixNode.findUnique({
        where: { tier_userId: { tier: 1, userId: pending.id } },
      }),
    ).toBeNull();
    expect(
      await prisma.matrixNode.findUnique({
        where: { tier_userId: { tier: 1, userId: waitingForSponsor.id } },
      }),
    ).toBeNull();
    expect(
      await prisma.matrixNode.findUnique({
        where: { tier_userId: { tier: 1, userId: windowMember.id } },
      }),
    ).toBeNull();
    expect(
      await prisma.matrixNode.findUnique({
        where: { tier_userId: { tier: 1, userId: earlyAccess.id } },
      }),
    ).not.toBeNull();

    const rajaNode = await prisma.matrixNode.findUniqueOrThrow({
      where: { tier_userId: { tier: 1, userId: raja.id } },
    });
    const kumarNode = await prisma.matrixNode.findUniqueOrThrow({
      where: { tier_userId: { tier: 1, userId: kumar.id } },
    });
    expect(rajaNode.sequenceNo).toBeLessThan(kumarNode.sequenceNo);
    expect(kumarNode.parentId).toBe(rajaNode.id);
    expect(
      await prisma.matrixNode.findUnique({
        where: { tier_userId: { tier: 1, userId: accepted.id } },
      }),
    ).toBeNull();
    expect(
      await prisma.matrixNode.findUnique({
        where: { tier_userId: { tier: 1, userId: fallback.id } },
      }),
    ).not.toBeNull();

    for (const tier of [2, 3, 4]) {
      const member = immediateTierMembers.get(tier);
      if (!member) throw new Error(`Missing tier ${tier} test member`);
      const node = await prisma.matrixNode.findUniqueOrThrow({
        where: { tier_userId: { tier, userId: member.id } },
      });
      const expectedSequenceNo = nextPositionByTier.get(tier);
      if (!expectedSequenceNo) throw new Error(`Missing expected tier ${tier} position`);
      expect(node.sequenceNo).toBe(expectedSequenceNo);
      expect(node.side).toBe(expectedSequenceNo % 2 === 0 ? "left" : "right");
      const expectedParent = await prisma.matrixNode.findUnique({
        where: { tier_sequenceNo: { tier, sequenceNo: Math.floor(expectedSequenceNo / 2) } },
        select: { id: true },
      });
      expect(node.parentId).toBe(expectedParent?.id);
    }

    const beforeWindowEnd = await processMatrixPlacements(new Date(now.getTime() + 30 * 60 * 1000));
    expect(beforeWindowEnd.placedByTier[1]).toBe(0);
    const afterWindowEnd = await processMatrixPlacements(
      new Date(now.getTime() + 2 * 60 * 60 * 1000),
    );
    expect(afterWindowEnd.placedByTier[1]).toBe(1);
    expect(
      await prisma.matrixNode.findUnique({
        where: { tier_userId: { tier: 1, userId: windowMember.id } },
      }),
    ).not.toBeNull();

    await prisma.refund.update({
      where: { id: pendingRefund.id },
      data: { status: "declined", openUserId: null },
    });
    const declinedUntil = new Date(now.getTime() + 3 * 60 * 60 * 1000);
    await prisma.order.update({
      where: { id: pendingOrderId },
      data: { refundEligibleUntil: declinedUntil, refundHoldUntil: declinedUntil },
    });
    const declinedWindow = await processMatrixPlacements(now);
    expect(declinedWindow.placedByTier[1]).toBe(0);
    expect(await getMatrixQueueHold(1, now)).toMatchObject({
      userId: pending.userId,
      reason: "refund_request_window",
    });
    expect(
      await prisma.matrixNode.findUnique({
        where: { tier_userId: { tier: 1, userId: pending.id } },
      }),
    ).toBeNull();
    await prisma.order.update({
      where: { id: pendingOrderId },
      data: { refundEligibleUntil: new Date(now.getTime() - 1), refundHoldUntil: null },
    });
    const afterDeclineAt = new Date(now.getTime() + 4 * 60 * 60 * 1000);
    const concurrentAfterDecline = await Promise.all([
      processMatrixPlacements(afterDeclineAt),
      processMatrixPlacements(afterDeclineAt),
    ]);
    expect(concurrentAfterDecline.reduce((sum, result) => sum + result.placedByTier[1]!, 0)).toBe(
      2,
    );
    expect((await processMatrixPlacements(afterDeclineAt)).placedByTier[1]).toBe(0);
    const pendingNode = await prisma.matrixNode.findUniqueOrThrow({
      where: { tier_userId: { tier: 1, userId: pending.id } },
    });
    const waitingNode = await prisma.matrixNode.findUniqueOrThrow({
      where: { tier_userId: { tier: 1, userId: waitingForSponsor.id } },
    });
    expect(waitingNode.parentId).toBe(pendingNode.id);
    expect(
      await prisma.matrixNode.findUnique({
        where: { tier_userId: { tier: 1, userId: pending.id } },
      }),
    ).not.toBeNull();

    for (const tier of [2, 3, 4]) {
      for (let index = 0; index < 3; index += 1) {
        const member = await createMember(nextUserId(), rootId, tier);
        await createActivation({
          userId: member.id,
          tier,
          activatedAt: new Date(now.getTime() - (3 - index) * 60 * 60 * 1000),
        });
      }
    }
    const concurrentNow = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    const concurrentRuns = await Promise.all([
      processMatrixPlacements(concurrentNow),
      processMatrixPlacements(concurrentNow),
    ]);
    expect(concurrentRuns.reduce((sum, result) => sum + result.placedByTier[2]!, 0)).toBe(3);
    expect(concurrentRuns.reduce((sum, result) => sum + result.placedByTier[3]!, 0)).toBe(3);
    expect(concurrentRuns.reduce((sum, result) => sum + result.placedByTier[4]!, 0)).toBe(3);
    expect((await processMatrixPlacements(concurrentNow)).placed).toBe(0);

    const tier2 = await prisma.matrixNode.findMany({
      where: { tier: 2 },
      orderBy: { sequenceNo: "asc" },
      select: { userId: true, sequenceNo: true, parentId: true, side: true },
    });
    expect(tier2.slice(0, 4).map(({ sequenceNo, side }) => [sequenceNo, side])).toEqual([
      [1, null],
      [2, "left"],
      [3, "right"],
      [4, "left"],
    ]);
    expect(tier2[3]?.parentId).toBe(
      (
        await prisma.matrixNode.findUnique({
          where: { tier_sequenceNo: { tier: 2, sequenceNo: 2 } },
          select: { id: true },
        })
      )?.id,
    );
    for (const tier of [3, 4]) {
      const nodes = await prisma.matrixNode.findMany({
        where: { tier },
        orderBy: { sequenceNo: "asc" },
        select: { sequenceNo: true, parentId: true, side: true },
      });
      expect(nodes.slice(0, 4).map(({ sequenceNo, side }) => [sequenceNo, side])).toEqual([
        [1, null],
        [2, "left"],
        [3, "right"],
        [4, "left"],
      ]);
      expect(nodes[3]?.parentId).toBe(
        (
          await prisma.matrixNode.findUnique({
            where: { tier_sequenceNo: { tier, sequenceNo: 2 } },
            select: { id: true },
          })
        )?.id,
      );
    }

    expect(
      await prisma.ledgerEntry.count({
        where: {
          OR: [
            { sourceOrderId: { in: createdOrderIds } },
            { qualifiedByOrderId: { in: createdOrderIds } },
          ],
        },
      }),
    ).toBe(0);
  }, 120_000);

  it("protects admin/member tree endpoints, search, empty views, cron auth, and positions for ten thousand members", async () => {
    const adminResponse = await fetch(`${baseUrl}/api/admin/matrix/1`, {
      headers: { Cookie: `access_token=${adminToken}` },
    });
    expect(adminResponse.status).toBe(200);
    const rootLevelResponse = await fetch(`${baseUrl}/api/admin/matrix/1/levels/0`, {
      headers: { Cookie: `access_token=${adminToken}` },
    });
    expect(rootLevelResponse.status).toBe(200);
    const rootLevel = (await rootLevelResponse.json()) as {
      nodes: Array<{ sequenceNo: number; depth: number }>;
    };
    expect(rootLevel.nodes[0]).toMatchObject({ sequenceNo: 1, depth: 0 });
    expect(typeof rootLevel.nodes[0]?.sequenceNo).toBe("number");
    for (const tier of [1, 2, 3, 4]) {
      const response = await fetch(`${baseUrl}/api/admin/matrix/${tier}`, {
        headers: { Cookie: `access_token=${adminToken}` },
      });
      expect(response.status).toBe(200);
      const summary = (await response.json()) as { tier: number; totalMembers: number };
      expect(summary.tier).toBe(tier);
      expect(summary.totalMembers).toBeGreaterThanOrEqual(1);
    }

    const member = await createMember(nextUserId());
    const memberToken = await addToken("member", member.id);
    const denied = await fetch(`${baseUrl}/api/admin/matrix/1`, {
      headers: { Cookie: `access_token=${memberToken}` },
    });
    expect(denied.status).toBe(403);
    const empty = await fetch(`${baseUrl}/api/matrix/4`, {
      headers: { Cookie: `access_token=${memberToken}` },
    });
    expect(empty.status).toBe(200);
    expect(await empty.json()).toMatchObject({ root: null, totalMembers: 0 });
    const hiddenSearch = await fetch(`${baseUrl}/api/matrix/1/search?userId=LT0000001`, {
      headers: { Cookie: `access_token=${memberToken}` },
    });
    expect(hiddenSearch.status).toBe(200);
    expect(await hiddenSearch.json()).toEqual({ path: [] });

    const unauthorizedCron = await fetch(`${baseUrl}/jobs/place-matrix`, { method: "POST" });
    expect(unauthorizedCron.status).toBe(401);
    const authorizedCron = await fetch(`${baseUrl}/jobs/place-matrix`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    });
    expect(authorizedCron.status).toBe(200);

    const amount = 10_000;
    const firstSequence = 2_000_000;
    const now = new Date();
    const activatedAt = new Date(now.getTime() - 72 * 60 * 60 * 1000);
    const userRows = Array.from({ length: amount }, (_, index) => {
      const userId = `LT${String(firstSequence + index).padStart(7, "0")}`;
      return {
        id: `matrix-stress-user-${String(index).padStart(5, "0")}`,
        userId,
        fullName: `Matrix stress ${index}`,
        email: `matrix-stress-${index}@example.test`,
        passwordHash: "matrix-test-disabled",
        referralCode: `s${String(index).padStart(6, "0")}`,
        sponsorId: rootId,
        level: 2,
        status: UserStatus.ACTIVE,
        createdAt: now,
        updatedAt: now,
      };
    });
    await prisma.user.createMany({ data: userRows });
    const tier2PackageId = packageIds.get(2)!;
    const orderRows = userRows.map((user, index) => {
      const orderId = `matrix-stress-order-${String(index).padStart(5, "0")}`;
      createdOrderIds.push(orderId);
      return {
        id: orderId,
        userId: user.id,
        packageId: tier2PackageId,
        pricePaise: 119_900,
        refundFeePaise: 0,
        gstRate: 18,
        status: "paid",
        activatedAt,
        refundEligibleUntil: new Date(activatedAt.getTime() + 24 * 60 * 60 * 1000),
        createdAt: activatedAt,
        updatedAt: activatedAt,
      };
    });
    await prisma.order.createMany({ data: orderRows });

    const placement = await processMatrixPlacements(new Date(now.getTime() + 24 * 60 * 60 * 1000));
    expect(placement.placedByTier[2]).toBe(amount);
    const nodes = await prisma.matrixNode.findMany({
      where: { tier: 2, userId: { in: userRows.map(({ id }) => id) } },
      orderBy: { sequenceNo: "asc" },
      select: { userId: true, sequenceNo: true, parentId: true, side: true },
    });
    expect(nodes).toHaveLength(amount);
    for (const node of [nodes[0], nodes[1], nodes[2], nodes.at(-1)]) {
      if (!node) throw new Error("Stress tree is missing an expected node");
      const expectedParentSequence = Math.floor(node.sequenceNo / 2);
      const expectedSide = node.sequenceNo % 2 === 0 ? "left" : "right";
      const parent = await prisma.matrixNode.findUnique({
        where: { tier_sequenceNo: { tier: 2, sequenceNo: expectedParentSequence } },
        select: { id: true },
      });
      expect(node.parentId).toBe(parent?.id);
      expect(node.side).toBe(expectedSide);
    }
    expect(
      await prisma.ledgerEntry.count({
        where: {
          OR: [
            { sourceOrderId: { in: createdOrderIds } },
            { qualifiedByOrderId: { in: createdOrderIds } },
          ],
        },
      }),
    ).toBe(0);

    const repeat = await processMatrixPlacements(new Date(now.getTime() + 48 * 60 * 60 * 1000));
    expect(repeat.placedByTier[2]).toBe(0);
    const lastUser = userRows.at(-1);
    if (!lastUser) throw new Error("Stress data is empty");
    const search = await fetch(
      `${baseUrl}/api/admin/matrix/2/search?userId=${encodeURIComponent(lastUser.userId)}`,
      { headers: { Cookie: `access_token=${adminToken}` } },
    );
    expect(search.status).toBe(200);
    const searchResult = (await search.json()) as { path: Array<{ userId: string }> };
    expect(searchResult.path.at(-1)?.userId).toBe(lastUser.userId);

    const rootNode = await prisma.matrixNode.findUnique({
      where: { tier_userId: { tier: 2, userId: rootId } },
      select: { id: true },
    });
    if (!rootNode) throw new Error("Tier 2 root is missing");
    const children = await getMatrixNodeChildren(2, rootNode.id);
    expect(children.left).not.toBeNull();
    expect(children.right).not.toBeNull();
  }, 240_000);
});
