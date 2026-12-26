import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiFetch } from "@/api/mutator";

const validEnv = {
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

describe("allowlisted server API mutator", () => {
  beforeEach(() => {
    vi.stubEnv("API_ORIGIN", validEnv.API_ORIGIN);
    vi.stubEnv("OIDC_ISSUER", validEnv.OIDC_ISSUER);
    vi.stubEnv("OIDC_CLIENT_ID", validEnv.OIDC_CLIENT_ID);
    vi.stubEnv("OIDC_REDIRECT_URI", validEnv.OIDC_REDIRECT_URI);
    vi.stubEnv("OIDC_POST_LOGOUT_REDIRECT_URI", validEnv.OIDC_POST_LOGOUT_REDIRECT_URI);
    vi.stubEnv("OIDC_CLIENT_SECRET", validEnv.OIDC_CLIENT_SECRET);
    vi.stubEnv("SESSION_KEY", validEnv.SESSION_KEY);
    vi.stubEnv("SESSION_DATABASE_URL", validEnv.SESSION_DATABASE_URL);
    vi.stubEnv("WEB_PREVIEW_MODE", validEnv.WEB_PREVIEW_MODE);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("calls only the allowlisted GET operation with no-store, no redirects and the caller bearer token", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ accountId: "01a27100-0000-7000-8000-000000000001" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const result = await apiFetch<{ data: unknown; status: number; headers: Headers }>("/api/v1/account", {
      headers: { Authorization: "Bearer fictional-token", Accept: "application/json" },
    });

    expect(result.status).toBe(200);
    expect(result.data).toEqual({ accountId: "01a27100-0000-7000-8000-000000000001" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("http://127.0.0.1:5100/api/v1/account");
    expect(init.method).toBe("GET");
    expect(init.cache).toBe("no-store");
    expect(init.redirect).toBe("error");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer fictional-token");
  });

  it("rejects caller-supplied proxy destinations and non-GET methods before fetching", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    for (const destination of [
      "https://attacker.example/api/v1/account",
      "//attacker.example/api/v1/account",
      "/api/v1/other",
      "/api/v1/account?next=https://attacker.example",
    ]) {
      await expect(apiFetch(destination)).rejects.toThrow("Unsupported API operation");
    }
    await expect(
      apiFetch("/api/v1/account", { method: "POST", body: "{}" }),
    ).rejects.toThrow("Unsupported API method");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns malformed content as undefined data so callers reject it through schema validation", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("not-json", { status: 200 }));
    const result = await apiFetch<{ data: unknown; status: number }>("/api/v1/account");
    expect(result.status).toBe(200);
    expect(result.data).toBeUndefined();
  });
});
