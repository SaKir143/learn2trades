import { createHash, randomBytes } from "node:crypto";
import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";

export const authRouter = Router();

const credentialsSchema = z.object({
  email: z.email().trim().toLowerCase(),
  password: z.string().min(12).max(128),
  name: z.string().trim().min(1).max(100).optional(),
});

function accessToken(userId: string) {
  return jwt.sign({ sub: userId }, process.env.JWT_ACCESS_SECRET!, {
    expiresIn: "15m",
  });
}

function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/auth",
    maxAge: 30 * 24 * 60 * 60 * 1000,
  };
}

async function issueRefreshToken(userId: string, response: import("express").Response) {
  const token = randomBytes(48).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await prisma.refreshToken.create({
    data: {
      tokenHash,
      userId,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });
  response.cookie("refresh_token", token, refreshCookieOptions());
}

authRouter.post("/register", async (request, response, next) => {
  try {
    const input = credentialsSchema.parse(request.body);
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      response.status(409).json({ error: "Email is already registered" });
      return;
    }
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await prisma.user.create({
      data: { email: input.email, passwordHash, name: input.name },
    });
    await issueRefreshToken(user.id, response);
    response.status(201).json({
      accessToken: accessToken(user.id),
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/login", async (request, response, next) => {
  try {
    const input = credentialsSchema.omit({ name: true }).parse(request.body);
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      response.status(401).json({ error: "Invalid email or password" });
      return;
    }
    await issueRefreshToken(user.id, response);
    response.json({
      accessToken: accessToken(user.id),
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/refresh", async (request, response, next) => {
  try {
    const token = request.cookies.refresh_token as string | undefined;
    if (!token) {
      response.status(401).json({ error: "Refresh token required" });
      return;
    }
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const record = await prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!record || record.revokedAt || record.expiresAt <= new Date()) {
      response.status(401).json({ error: "Invalid refresh token" });
      return;
    }
    await prisma.refreshToken.update({
      where: { id: record.id },
      data: { revokedAt: new Date() },
    });
    await issueRefreshToken(record.userId, response);
    response.json({ accessToken: accessToken(record.userId) });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/logout", async (request, response) => {
  const token = request.cookies.refresh_token as string | undefined;
  if (token) {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  response.clearCookie("refresh_token", refreshCookieOptions());
  response.status(204).send();
});

