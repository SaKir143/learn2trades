import { HealthController } from "./health.controller";

describe("HealthController", () => {
  it("returns the shared health payload", () => {
    expect(new HealthController().getHealth()).toEqual({
      status: "ok",
      service: "learn-api",
    });
  });
});
