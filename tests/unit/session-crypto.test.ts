import { describe, expect, it } from "vitest";

import {
  createCsrfToken,
  decryptPrivatePayload,
  encryptPrivatePayload,
  hashOpaque,
  parseSessionBundle,
  randomToken,
  safeEqualText,
} from "@/server/session-crypto";

const secret = "fictional-session-key-with-at-least-32-characters";

describe("session encryption and opaque identifiers", () => {
  it("encrypts and decrypts a session payload without exposing token or subject plaintext", async () => {
    const bundle = {
      issuer: "http://localhost:5101",
      subject: "fictional-foundation-user",
      accessToken: "fictional-access-token-marker",
      refreshToken: "fictional-refresh-token-marker",
      idToken: "fictional-id-token-marker",
      accessTokenExpiresAt: Date.now() + 900_000,
      csrfToken: createCsrfToken(),
    };
    const encrypted = await encryptPrivatePayload(bundle, secret);

    expect(encrypted).not.toContain("fictional-access-token-marker");
    expect(encrypted).not.toContain("fictional-refresh-token-marker");
    expect(encrypted).not.toContain("fictional-foundation-user");
    await expect(decryptPrivatePayload(encrypted, secret)).resolves.toMatchObject(bundle);
    expect(parseSessionBundle(await decryptPrivatePayload(encrypted, secret))).toEqual(bundle);
  });

  it("fails decryption for tampering or a rotated key", async () => {
    const encrypted = await encryptPrivatePayload({ nonce: "fictional-nonce" }, secret);
    const middle = Math.floor(encrypted.length / 2);
    const replacement = encrypted[middle] === "A" ? "B" : "A";
    const tampered = `${encrypted.slice(0, middle)}${replacement}${encrypted.slice(middle + 1)}`;
    await expect(decryptPrivatePayload(tampered, secret)).rejects.toThrow();
    await expect(decryptPrivatePayload(encrypted, "different-fictional-secret-with-at-least-32-chars")).rejects.toThrow();
  });

  it("creates random opaque tokens, hashes identifiers and compares in constant time", () => {
    const first = randomToken(32);
    const second = randomToken(32);
    expect(first).not.toBe(second);
    expect(first.length).toBeGreaterThanOrEqual(40);
    expect(hashOpaque(first)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashOpaque(first)).not.toContain(first);
    expect(safeEqualText(first, first)).toBe(true);
    expect(safeEqualText(first, second)).toBe(false);
    expect(safeEqualText(first, "short")).toBe(false);
  });
});
