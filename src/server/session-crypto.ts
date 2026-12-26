import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { EncryptJWT, jwtDecrypt, type JWTPayload } from "jose";
import { z } from "zod";

export const sessionBundleSchema = z
  .object({
    issuer: z.string().min(1),
    subject: z.string().min(1),
    accessToken: z.string().min(1),
    refreshToken: z.string().min(1).optional(),
    idToken: z.string().min(1).optional(),
    accessTokenExpiresAt: z.number().int().nonnegative(),
    csrfToken: z.string().min(32),
  })
  .strict();

export type SessionBundle = z.infer<typeof sessionBundleSchema>;

export const authTransactionPayloadSchema = z
  .object({
    nonce: z.string().min(1),
    codeVerifier: z.string().min(1),
    returnTo: z.string().startsWith("/"),
  })
  .strict();

export type AuthTransactionPayload = z.infer<typeof authTransactionPayloadSchema>;

function deriveKey(secret: string) {
  return new Uint8Array(createHash("sha256").update(secret, "utf8").digest());
}

export async function encryptPrivatePayload(
  payload: Record<string, unknown>,
  secret: string,
): Promise<string> {
  return new EncryptJWT(payload as JWTPayload)
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .encrypt(deriveKey(secret));
}

export async function decryptPrivatePayload(
  token: string,
  secret: string,
): Promise<Record<string, unknown>> {
  const { payload } = await jwtDecrypt(token, deriveKey(secret));
  return payload as Record<string, unknown>;
}

export function parseSessionBundle(payload: unknown): SessionBundle {
  return sessionBundleSchema.parse(payload);
}

export function parseAuthTransactionPayload(payload: unknown): AuthTransactionPayload {
  return authTransactionPayloadSchema.parse(payload);
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function createCsrfToken(): string {
  return randomToken(32);
}

export function hashOpaque(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function safeEqualText(first: string, second: string): boolean {
  const firstHash = createHash("sha256").update(first, "utf8").digest();
  const secondHash = createHash("sha256").update(second, "utf8").digest();
  return timingSafeEqual(firstHash, secondHash);
}
