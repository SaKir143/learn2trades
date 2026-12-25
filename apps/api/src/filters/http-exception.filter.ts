import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  type ExceptionFilter,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { formatApiError } from "../middleware/error";

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const message =
      status >= HttpStatus.INTERNAL_SERVER_ERROR
        ? "Internal server error"
        : exception instanceof HttpException
          ? exception.message
          : "Request failed";

    response.status(status).json(formatApiError(status, message));

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      console.error(JSON.stringify({ event: "request_error", method: request.method, status }));
    }
  }
}
