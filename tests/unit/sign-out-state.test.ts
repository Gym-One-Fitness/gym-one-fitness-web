import { describe, expect, it } from "vitest";

import {
  parseSignOutWarnings,
  signOutWarningDescription,
} from "@/server/sign-out-state";

describe("sign-out warning state", () => {
  it("parses only allowlisted warning codes from local and identity callback state", () => {
    expect(parseSignOutWarnings("revocation,session", "session,identity")).toEqual([
      "revocation",
      "session",
      "identity",
    ]);
    expect(parseSignOutWarnings("unexpected,revocation", ["session", "other"])).toEqual([
      "revocation",
      "session",
    ]);
    expect(parseSignOutWarnings(undefined, "")).toEqual([]);
  });

  it("describes each failed step accurately and in a stable order", () => {
    expect(signOutWarningDescription([])).toBe("Sign in again to view your account.");
    expect(signOutWarningDescription(["session"])).toBe(
      "Your browser session has been cleared, but server session removal could not be confirmed.",
    );
    expect(signOutWarningDescription(["revocation", "session"])).toBe(
      "Your browser session has been cleared, but remote token revocation and server session removal could not be confirmed.",
    );
    expect(signOutWarningDescription(["revocation", "session", "identity"])).toBe(
      "Your browser session has been cleared, but remote token revocation, server session removal and identity provider sign-out could not be confirmed.",
    );
  });
});
