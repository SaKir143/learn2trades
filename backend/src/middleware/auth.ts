import type { NextFunction, Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";

export interface AuthRequest extends Request {
  userId?: string;
}

export function requireAuth(request: AuthRequest, response: Response, next: NextFunction) {
  const authorization = request.headers.authorization;
  if (!authorization?.startsWith("Bearer ")) {
    response.status(401).json({ error: "Access token required" });
    return;
  }
  try {
    const payload = jwt.verify(
      authorization.slice(7),
      process.env.JWT_ACCESS_SECRET!,
    ) as JwtPayload;
    if (!payload.sub) {
      response.status(401).json({ error: "Invalid access token" });
      return;
    }
    request.userId = payload.sub;
    next();
  } catch {
    response.status(401).json({ error: "Invalid or expired access token" });
  }
}

