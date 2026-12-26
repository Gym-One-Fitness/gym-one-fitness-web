import "server-only";

import { z } from "zod";

import { getCurrentAccount } from "@/api/generated/account";

const currentAccountSchema = z.object({ accountId: z.string().uuid() }).strict();

const problemDetailsSchema = z
  .object({
    type: z.string().min(1),
    title: z.string().min(1),
    status: z.number().int(),
    code: z.string().min(1),
    detail: z.string().min(1),
    traceId: z.string().min(1),
  })
  .strict();

const safeTraceId = /^[A-Za-z0-9._-]{1,128}$/;

export type AccountReadResult =
  | { kind: "signed-in"; accountId: string }
  | { kind: "sign-in-required" }
  | { kind: "denied"; traceId?: string }
  | { kind: "unavailable" };

export async function readCurrentAccount(accessToken: string): Promise<AccountReadResult> {
  let response;
  try {
    response = await getCurrentAccount({
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
    });
  } catch {
    return { kind: "unavailable" };
  }

  if (response.status === 200) {
    const parsed = currentAccountSchema.safeParse(response.data);
    return parsed.success
      ? { kind: "signed-in", accountId: parsed.data.accountId }
      : { kind: "unavailable" };
  }

  if (response.status === 401) {
    const problem = problemDetailsSchema.safeParse(response.data);
    return problem.success && problem.data.code === "AUTHENTICATION_REQUIRED"
      ? { kind: "sign-in-required" }
      : { kind: "unavailable" };
  }

  if (response.status === 403) {
    const problem = problemDetailsSchema.safeParse(response.data);
    if (!problem.success || problem.data.code !== "ACCOUNT_ACCESS_DENIED") {
      return { kind: "unavailable" };
    }
    return safeTraceId.test(problem.data.traceId)
      ? { kind: "denied", traceId: problem.data.traceId }
      : { kind: "denied" };
  }

  return { kind: "unavailable" };
}
