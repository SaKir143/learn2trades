import { healthResponseSchema } from "./index";

describe("healthResponseSchema", () => {
  it("accepts the API health response contract", () => {
    expect(healthResponseSchema.parse({ status: "ok", service: "learn-api" })).toEqual({
      status: "ok",
      service: "learn-api",
    });
  });

  it("rejects unhealthy or malformed responses", () => {
    expect(healthResponseSchema.safeParse({ status: "down", service: "learn-api" }).success).toBe(
      false,
    );
  });
});
