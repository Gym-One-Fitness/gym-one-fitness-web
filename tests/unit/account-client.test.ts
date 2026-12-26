import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentAccount = vi.hoisted(() => vi.fn());

vi.mock("@/api/generated/account", () => ({ getCurrentAccount }));

import { readCurrentAccount } from "@/server/account-client";

const accountId = "01a27100-0000-7000-8000-000000000001";
const problem = (status: 401 | 403, code: string, traceId = "fictional-trace-123") => ({
  data: {
    type: "https://api.gymonefitness.co.uk/errors/example",
    title: "Example",
    status,
    code,
    detail: "Safe fictional detail.",
    traceId,
  },
  status,
  headers: new Headers({ "cache-control": "no-store" }),
});

describe("generated account client wrapper", () => {
  beforeEach(() => {
    getCurrentAccount.mockReset();
  });

  it("returns only the opaque accountId for a valid 200 response", async () => {
    getCurrentAccount.mockResolvedValue({
      data: { accountId },
      status: 200,
      headers: new Headers(),
    });
    await expect(readCurrentAccount("fictional-access-token")).resolves.toEqual({
      kind: "signed-in",
      accountId,
    });
    expect(getCurrentAccount).toHaveBeenCalledWith({
      headers: { Authorization: "Bearer fictional-access-token", Accept: "application/json" },
    });
  });

  it("maps 401 to sign-in required and 403 to a generic denial with a safe trace reference", async () => {
    getCurrentAccount.mockResolvedValueOnce(problem(401, "AUTHENTICATION_REQUIRED"));
    await expect(readCurrentAccount("token")).resolves.toEqual({ kind: "sign-in-required" });

    getCurrentAccount.mockResolvedValueOnce(problem(403, "ACCOUNT_ACCESS_DENIED", "safe-trace_1"));
    await expect(readCurrentAccount("token")).resolves.toEqual({
      kind: "denied",
      traceId: "safe-trace_1",
    });

    getCurrentAccount.mockResolvedValueOnce(problem(403, "ACCOUNT_ACCESS_DENIED", "unsafe trace with spaces"));
    await expect(readCurrentAccount("token")).resolves.toEqual({ kind: "denied" });
  });

  it("treats extra fields, invalid problem bodies, 5xx and transport failures as unavailable", async () => {
    getCurrentAccount.mockResolvedValueOnce({
      data: { accountId, subject: "fictional-foundation-user" },
      status: 200,
      headers: new Headers(),
    });
    await expect(readCurrentAccount("token")).resolves.toEqual({ kind: "unavailable" });

    getCurrentAccount.mockResolvedValueOnce({
      data: { status: 403 },
      status: 403,
      headers: new Headers(),
    });
    await expect(readCurrentAccount("token")).resolves.toEqual({ kind: "unavailable" });

    getCurrentAccount.mockResolvedValueOnce({
      data: { detail: "service unavailable" },
      status: 503,
      headers: new Headers(),
    });
    await expect(readCurrentAccount("token")).resolves.toEqual({ kind: "unavailable" });

    getCurrentAccount.mockRejectedValueOnce(new Error("network marker"));
    await expect(readCurrentAccount("token")).resolves.toEqual({ kind: "unavailable" });
  });
});
