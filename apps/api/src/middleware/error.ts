import type { ErrorRequestHandler, Response } from "express";
import { randomUUID } from "node:crypto";
import { ZodError } from "zod";

export function formatApiError(status: number, message: string) {
  return {
    error: {
      code: status >= 500 ? "INTERNAL_SERVER_ERROR" : "REQUEST_ERROR",
      message: status >= 500 ? "Internal server error" : message,
      requestId: randomUUID(),
    },
  };
}

export function sendApiError(response: Response, status: number, message: string) {
  response.status(status).json(formatApiError(status, message));
}

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  const status =
    error instanceof ZodError ? 400 : typeof error.status === "number" ? error.status : 500;
  if (status >= 500) {
    console.error(JSON.stringify({ event: "request_error", status }));
  }
  sendApiError(response, status, error instanceof ZodError ? "Invalid request" : error.message);
};
