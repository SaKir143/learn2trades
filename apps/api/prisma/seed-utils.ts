import { randomInt } from "node:crypto";
import argon2 from "argon2";

const REFERRAL_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

export function generateReferralCode(): string {
  let code = "";

  do {
    code = Array.from(
      { length: 7 },
      () => REFERRAL_ALPHABET[randomInt(REFERRAL_ALPHABET.length)],
    ).join("");
  } while (!/\d/.test(code));

  return code;
}

export async function hashSeedPassword(password: string): Promise<string> {
  if (password.length < 8) {
    throw new Error("Seed passwords must contain at least 8 characters.");
  }

  return argon2.hash(password, { type: argon2.argon2id });
}
