import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

export const jobsRouter = Router();

const createJobSchema = z.object({
  type: z.string().trim().min(1).max(100),
  payload: z.record(z.string(), z.unknown()).default({}),
  availableAt: z.coerce.date().optional(),
  uniqueKey: z.string().trim().min(1).max(191),
});

jobsRouter.post("/", requireAuth, async (request, response, next) => {
  try {
    const input = createJobSchema.parse(request.body);
    const job = await prisma.job.create({
      data: {
        type: input.type,
        payload: input.payload as Prisma.InputJsonObject,
        runAt: input.availableAt,
        uniqueKey: input.uniqueKey,
      },
    });
    response.status(201).json(job);
  } catch (error) {
    next(error);
  }
});
