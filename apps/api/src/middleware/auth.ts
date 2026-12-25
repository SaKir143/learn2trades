import type { NextFunction, Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { sendApiError } from "./error.js";

export interface AuthRequest extends Request {
  userId?: string;
}

export function requireAuth(request: AuthRequest, response: Response, next: NextFunction) {
  const authorization = request.headers.authorization;
  if (!authorization?.startsWith("Bearer ")) {
    sendApiError(response, 401, "Access token required");
    return;
  }
  try {
    const payload = jwt.verify(
      authorization.slice(7),
      process.env.JWT_ACCESS_SECRET!,
    ) as JwtPayload;
    if (!payload.sub) {
      sendApiError(response, 401, "Invalid access token");
      return;
    }
    request.userId = payload.sub;
    next();
  } catch {
    sendApiError(response, 401, "Invalid or expired access token");
  }
}
