import { describe, expect, it } from "vitest";

import { parseServerEnv } from "@/config/env";
import {
  hasTrustedOrigin,
  normalizeReturnTo,
  requestOrigin,
  sessionCookieOptions,
  transactionCookieOptions,
  verifyCsrf,
} from "@/server/request-security";

const env = parseServerEnv({
  API_ORIGIN: "http://localhost:5100",
  OIDC_ISSUER: "http://localhost:5101",
  OIDC_CLIENT_ID: "gym-web",
  OIDC_REDIRECT_URI: "http://localhost:3000/oidc/callback",
  OIDC_POST_LOGOUT_REDIRECT_URI: "http://localhost:3000/signed-out",
  OIDC_CLIENT_SECRET: "fictional-secret",
  SESSION_KEY: "fictional-session-key-with-at-least-32-characters",
  SESSION_DATABASE_URL: "postgresql://gym_web:fictional@localhost:55432/gym_one_sessions",
  WEB_PREVIEW_MODE: "false",
});

describe("request security helpers", () => {
  it("only accepts allowlisted relative return paths", () => {
    expect(normalizeReturnTo("/staff")).toBe("/staff");
    expect(normalizeReturnTo("/admin")).toBe("/admin");
    expect(normalizeReturnTo("https://attacker.example")).toBe("/account");
    expect(normalizeReturnTo("//attacker.example")).toBe("/account");
    expect(normalizeReturnTo("/account/../admin")).toBe("/account");
    expect(normalizeReturnTo(null)).toBe("/account");
  });

  it("requires the exact trusted origin and compares CSRF tokens", () => {
    expect(hasTrustedOrigin(new Request("http://localhost:3000/auth/sign-out", { headers: { origin: "http://localhost:3000" } }), env)).toBe(true);
    expect(hasTrustedOrigin(new Request("http://localhost:3000/auth/sign-out", { headers: { origin: "https://attacker.example" } }), env)).toBe(false);
    expect(hasTrustedOrigin(new Request("http://localhost:3000/auth/sign-out"), env)).toBe(false);
    expect(verifyCsrf("fictional-csrf", "fictional-csrf")).toBe(true);
    expect(verifyCsrf("fictional-csrf", "other")).toBe(false);
    expect(verifyCsrf(undefined, "fictional-csrf")).toBe(false);
    expect(verifyCsrf("fictional-csrf", null)).toBe(false);
  });

  it("derives the request origin from Host and rejects mismatched forwarded hosts", () => {
    const trusted = new Request("http://localhost:3000/oidc/callback", {
      headers: { host: "localhost:3000" },
    });
    expect(requestOrigin(trusted)).toBe("http://localhost:3000");

    const proxied = new Request("http://localhost:3000/oidc/callback", {
      headers: {
        host: "localhost:3000",
        "x-forwarded-host": "localhost:3000",
        "x-forwarded-proto": "https",
      },
    });
    expect(requestOrigin(proxied)).toBe("https://localhost:3000");

    const spoofedHost = new Request("http://localhost:3000/oidc/callback", {
      headers: {
        host: "attacker.example",
        "x-forwarded-host": "localhost:3000",
      },
    });
    expect(requestOrigin(spoofedHost)).toBeNull();

    const mismatchedForwardedHost = new Request("http://localhost:3000/oidc/callback", {
      headers: {
        host: "localhost:3000",
        "x-forwarded-host": "attacker.example",
      },
    });
    expect(requestOrigin(mismatchedForwardedHost)).toBeNull();
  });

  it("sets host-only, Secure, HttpOnly, SameSite cookies with scoped paths", () => {
    expect(sessionCookieOptions(60)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60,
    });
    expect(sessionCookieOptions(60)).not.toHaveProperty("domain");
    expect(transactionCookieOptions()).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/oidc/callback",
      maxAge: 600,
    });
  });
});
