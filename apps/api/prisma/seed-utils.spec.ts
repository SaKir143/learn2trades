import argon2 from "argon2";
import { generateReferralCode, hashSeedPassword } from "./seed-utils";

describe("database seed helpers", () => {
  it("generates seven-character lowercase referral codes containing a digit", () => {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const code = generateReferralCode();
      expect(code).toMatch(/^[a-z0-9]{7}$/);
      expect(code).toMatch(/\d/);
    }
  });

  it("hashes seed passwords using Argon2id", async () => {
    const hash = await hashSeedPassword("sample-password");

    expect(hash).not.toBe("sample-password");
    expect(await argon2.verify(hash, "sample-password")).toBe(true);
    expect(hash.startsWith("$argon2id$")).toBe(true);
  });

  it("rejects seed passwords shorter than eight characters", async () => {
    await expect(hashSeedPassword("short")).rejects.toThrow(
      "Seed passwords must contain at least 8 characters.",
    );
  });
});
