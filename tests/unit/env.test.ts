import { describe, expect, it } from "vitest";

import { parseServerEnv, serverEnvSchema } from "@/config/env";

const validEnv = {
  API_ORIGIN: "http://localhost:5000",
  OIDC_ISSUER: "https://auth.staging.example",
  OIDC_CLIENT_ID: "gym-one-fitness-web-local",
  OIDC_REDIRECT_URI: "http://localhost:3000/oidc/callback",
  OIDC_POST_LOGOUT_REDIRECT_URI: "http://localhost:3000/signed-out",
  OIDC_CLIENT_SECRET: "fictional-local-secret-value",
  SESSION_KEY: "fictional-session-key-with-at-least-32-characters",
};

describe("server configuration validation", () => {
  it("parses a complete fictional configuration", () => {
    expect(parseServerEnv(validEnv)).toEqual(validEnv);
    expect(serverEnvSchema.safeParse(validEnv).success).toBe(true);
  });

  it("fails clearly with missing and invalid variable names without exposing values", () => {
    const secret = "fictional-marker-should-not-appear";
    expect(() =>
      parseServerEnv({
        ...validEnv,
        API_ORIGIN: "not-a-url",
        OIDC_ISSUER: "javascript:alert(1)",
        OIDC_CLIENT_SECRET: "",
        SESSION_KEY: "too-short",
        OIDC_CLIENT_ID: "",
      }),
    ).toThrowError(
      "Invalid server configuration: API_ORIGIN, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, OIDC_ISSUER, SESSION_KEY. Copy .env.example to .env.local and provide valid values.",
    );

    try {
      parseServerEnv({
        ...validEnv,
        OIDC_ISSUER: secret,
      });
      throw new Error("Expected validation to fail");
    } catch (error) {
      expect(String(error)).toContain("OIDC_ISSUER");
      expect(String(error)).not.toContain(secret);
    }
  });

  it("rejects a session key shorter than 32 characters", () => {
    expect(() =>
      parseServerEnv({ ...validEnv, SESSION_KEY: "fictional-short-session-key" }),
    ).toThrowError(/SESSION_KEY/);
  });
});
