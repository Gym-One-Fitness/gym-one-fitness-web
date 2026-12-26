import "server-only";

export const SIGN_OUT_WARNING_CODES = ["revocation", "session", "identity"] as const;

export type SignOutWarningCode = (typeof SIGN_OUT_WARNING_CODES)[number];

const WARNING_LABELS: Record<SignOutWarningCode, string> = {
  revocation: "remote token revocation",
  session: "server session removal",
  identity: "identity provider sign-out",
};

function isSignOutWarning(value: string): value is SignOutWarningCode {
  return (SIGN_OUT_WARNING_CODES as readonly string[]).includes(value);
}

export function parseSignOutWarnings(
  ...values: Array<string | string[] | undefined>
): SignOutWarningCode[] {
  const warnings = new Set<SignOutWarningCode>();
  for (const value of values.flat()) {
    if (typeof value !== "string") continue;
    for (const part of value.split(",")) {
      const trimmed = part.trim();
      if (isSignOutWarning(trimmed)) warnings.add(trimmed);
    }
  }
  return SIGN_OUT_WARNING_CODES.filter((code) => warnings.has(code));
}

export function signOutWarningDescription(warnings: readonly SignOutWarningCode[]): string {
  if (warnings.length === 0) return "Sign in again to view your account.";
  const labels = warnings.map((warning) => WARNING_LABELS[warning]);
  const list =
    labels.length === 1
      ? labels[0]
      : `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
  return `Your browser session has been cleared, but ${list} could not be confirmed.`;
}
