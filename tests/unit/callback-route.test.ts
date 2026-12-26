// @vitest-environment node

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const env = {
  API_ORIGIN: "http://127.0.0.1:5100",
  OIDC_ISSUER: "http://127.0.0.1:5101",
  OIDC_CLIENT_ID: "gym-web",
  OIDC_REDIRECT_URI: "http://localhost:3000/oidc/callback",
  OIDC_POST_LOGOUT_REDIRECT_URI: "http://localhost:3000/signed-out",
  OIDC_CLIENT_SECRET: "fictional-local-secret-value",
  SESSION_KEY: "fictional-session-key-with-at-least-32-characters",
  SESSION_DATABASE_URL: "postgresql://gym_web:fictional@127.0.0.1:55432/gym_one_sessions",
  WEB_PREVIEW_MODE: "false",
};

describe("OIDC callback route rejection paths", () => {
  beforeEach(() => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects a callback for an untrusted host or origin without touching the session store or existing session", async () => {
    const { GET } = await import("@/app/oidc/callback/route");
    for (const target of [
      new NextRequest("http://attacker.example/oidc/callback?code=fictional&state=fictional", {
        headers: { host: "attacker.example" },
      }),
      new NextRequest("http://attacker.example/oidc/callback?code=fictional&state=fictional", {
        headers: {
          host: "attacker.example",
          "x-forwarded-host": "localhost:3000",
        },
      }),
    ]) {
      const response = await GET(target);
      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe("http://localhost:3000/account?error=sign-in");
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("set-cookie")).toContain("gym_oidc_tx=");
      expect(response.headers.get("set-cookie")).not.toContain("gym_session=");
    }
  });

  it("rejects a callback on the wrong path or with missing parameters", async () => {
    const { GET } = await import("@/app/oidc/callback/route");
    for (const target of [
      "http://localhost:3000/oidc/other?code=fictional&state=fictional",
      "http://localhost:3000/oidc/callback?state=fictional",
      "http://localhost:3000/oidc/callback?code=fictional&state=fictional&error=access_denied",
    ]) {
      const response = await GET(new NextRequest(target, { headers: { host: "localhost:3000" } }));
      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe("http://localhost:3000/account?error=sign-in");
    }
  });

  it("rejects non-GET methods on callback and sign-in routes", async () => {
    const callback = await import("@/app/oidc/callback/route");
    const signIn = await import("@/app/auth/sign-in/route");
    const signOut = await import("@/app/auth/sign-out/route");
    const responses = [
      callback.POST(),
      signIn.POST(),
      signOut.GET(),
    ];
    for (const response of responses) {
      expect(response.status).toBe(405);
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("rejects cross-site clear-session requests and clears cookies only for same-origin flows", async () => {
    const { GET } = await import("@/app/auth/clear-session/route");
    const rejectedHeaders: Array<Record<string, string>> = [
      { "sec-fetch-site": "cross-site" },
      {},
    ];
    for (const headers of rejectedHeaders) {
      const rejected = await GET(
        new NextRequest("http://localhost:3000/auth/clear-session?returnTo=%2Faccount", { headers }),
      );
      expect(rejected.status).toBe(403);
      expect(rejected.headers.get("set-cookie")).toBeNull();
    }

    const sameOrigin = await GET(
      new NextRequest("http://localhost:3000/auth/clear-session?returnTo=https%3A%2F%2Fattacker.example", {
        headers: { "sec-fetch-site": "same-origin" },
      }),
    );
    expect(sameOrigin.status).toBe(303);
    expect(sameOrigin.headers.get("location")).toBe(
      "http://localhost:3000/account?reason=sign-in-required",
    );
    expect(sameOrigin.headers.get("set-cookie")).toContain("gym_session=");
  });
});
