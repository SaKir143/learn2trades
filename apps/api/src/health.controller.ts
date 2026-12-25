import { Controller, Get } from "@nestjs/common";
import type { HealthResponse } from "@learn2trades/shared";

@Controller("api/health")
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    return { status: "ok", service: "learn-api" };
  }
}
