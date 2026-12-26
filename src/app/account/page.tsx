import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AccountPreviewContent } from "@/components/account-preview-content";
import {
  AccessDeniedPanel,
  AccountLoadedPanel,
  AccountUnavailablePanel,
  SessionUnavailablePanel,
  SignedOutPanel,
} from "@/components/account/account-panels";
import { loadAccountState } from "@/server/account-session";
import { SESSION_COOKIE } from "@/server/request-security";
import { getRuntimeEnv, getSessionStore } from "@/server/runtime";

type AccountPageParams = {
  error?: string | string[];
  reason?: string | string[];
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<AccountPageParams> }) {
  const env = getRuntimeEnv();
  if (env.WEB_PREVIEW_MODE) {
    return <AccountPreviewContent />;
  }

  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : undefined;
  const reason = typeof params.reason === "string" ? params.reason : undefined;

  const sessionId = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!sessionId) {
    if (error === "store-unavailable") {
      return <SessionUnavailablePanel />;
    }
    const description =
      error === "sign-in-unavailable"
        ? "Sign in is temporarily unavailable. Try again to start a new session."
        : reason === "sign-in-required"
          ? "Sign in to view your account. Your previous session has ended."
          : "Sign in to view your account.";
    return <SignedOutPanel description={description} />;
  }

  const state = await loadAccountState({
    sessionId,
    env,
    store: getSessionStore(env),
  });

  if (state.kind === "redirect-sign-in") {
    redirect(
      `/auth/clear-session?reason=${state.reason}&returnTo=${encodeURIComponent("/account")}`,
    );
  }

  if (state.kind === "unavailable") {
    return <AccountUnavailablePanel csrfToken={state.csrfToken} />;
  }

  if (state.kind === "denied") {
    return <AccessDeniedPanel traceId={state.traceId} csrfToken={state.csrfToken} />;
  }

  return <AccountLoadedPanel accountId={state.accountId} csrfToken={state.csrfToken} />;
}
