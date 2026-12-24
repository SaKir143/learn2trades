import type { ErrorRequestHandler } from "express";

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  const status = typeof error.status === "number" ? error.status : 500;
  if (process.env.NODE_ENV !== "production") {
    console.error(error);
  }
  response.status(status).json({
    error: status === 500 ? "Internal server error" : error.message,
  });
};

