import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AccessDeniedPanel, SignedOutPanel } from "@/components/account/account-panels";
import { PortalPlaceholder } from "@/components/portal-placeholder";
import type { PortalKey } from "@/lib/portals";
import { loadPortalAccessState } from "@/server/account-session";
import { SESSION_COOKIE } from "@/server/request-security";
import { getRuntimeEnv, getSessionStore } from "@/server/runtime";

export async function ProtectedPortalPage({ portal }: { portal: PortalKey }) {
  const env = getRuntimeEnv();
  if (env.WEB_PREVIEW_MODE) {
    return <PortalPlaceholder portal={portal} />;
  }

  const sessionId = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!sessionId) {
    return <SignedOutPanel description="Sign in to check access to this portal." returnTo={`/${portal}`} />;
  }

  const state = await loadPortalAccessState({
    sessionId,
    env,
    store: getSessionStore(env),
  });

  if (state.kind === "redirect-sign-in") {
    redirect(
      `/auth/clear-session?reason=${state.reason}&returnTo=${encodeURIComponent(`/${portal}`)}`,
    );
  }

  return (
    <AccessDeniedPanel
      title="You don’t have access to this portal"
      description="Signed-in Foundation Customer accounts cannot open the staff, trainer or administrator placeholders."
      csrfToken={state.csrfToken}
    />
  );
}
