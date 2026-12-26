import { describe, expect, it } from "vitest";

import { apiOrigin, parseServerEnv, serverEnvSchema, webOrigin } from "@/config/env";

const validEnv = {
  API_ORIGIN: "http://localhost:5100",
  OIDC_ISSUER: "http://localhost:5101",
  OIDC_CLIENT_ID: "gym-web-local",
  OIDC_REDIRECT_URI: "http://localhost:3000/oidc/callback",
  OIDC_POST_LOGOUT_REDIRECT_URI: "http://localhost:3000/signed-out",
  OIDC_CLIENT_SECRET: "fictional-local-secret-value",
  SESSION_KEY: "fictional-session-key-with-at-least-32-characters",
  SESSION_DATABASE_URL: "postgresql://gym_web:fictional-local-password@localhost:55432/gym_one_sessions",
  WEB_PREVIEW_MODE: "true",
};

describe("server configuration validation", () => {
  it("parses a complete fictional configuration and exposes trusted origins", () => {
    expect(parseServerEnv(validEnv)).toEqual({
      ...validEnv,
      WEB_PREVIEW_MODE: true,
    });
    expect(serverEnvSchema.safeParse(validEnv).success).toBe(true);
    expect(webOrigin(parseServerEnv(validEnv))).toBe("http://localhost:3000");
    expect(apiOrigin(parseServerEnv(validEnv))).toBe("http://localhost:5100");
    expect(parseServerEnv({ ...validEnv, WEB_PREVIEW_MODE: undefined }).WEB_PREVIEW_MODE).toBe(false);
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
        SESSION_DATABASE_URL: "https://not-postgres.example/db",
        OIDC_CLIENT_ID: "",
      }),
    ).toThrowError(
      "Invalid server configuration: API_ORIGIN, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, OIDC_ISSUER, SESSION_DATABASE_URL, SESSION_KEY. Copy .env.example to .env.local and provide valid values.",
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

  it("rejects a session key shorter than 32 characters and mismatched callback origins", () => {
    expect(() =>
      parseServerEnv({ ...validEnv, SESSION_KEY: "fictional-short-session-key" }),
    ).toThrowError(/SESSION_KEY/);
    expect(() =>
      parseServerEnv({
        ...validEnv,
        OIDC_POST_LOGOUT_REDIRECT_URI: "https://other.example/signed-out",
      }),
    ).toThrowError(/OIDC_POST_LOGOUT_REDIRECT_URI/);
    expect(() =>
      parseServerEnv({ ...validEnv, OIDC_REDIRECT_URI: "http://localhost:3000/other" }),
    ).toThrowError(/OIDC_REDIRECT_URI/);
    expect(() =>
      parseServerEnv({ ...validEnv, WEB_PREVIEW_MODE: "yes" }),
    ).toThrowError(/WEB_PREVIEW_MODE/);
  });
});
