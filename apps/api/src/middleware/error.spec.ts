import { formatApiError } from "./error";

describe("formatApiError", () => {
  it("uses the same envelope for client and server errors", () => {
    expect(formatApiError(401, "Unauthorized")).toMatchObject({
      error: {
        code: "REQUEST_ERROR",
        message: "Unauthorized",
      },
    });
    expect(formatApiError(500, "Internal server error")).toMatchObject({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Internal server error",
      },
    });
    expect(formatApiError(401, "Unauthorized").error.requestId).toBeTruthy();
  });
});
