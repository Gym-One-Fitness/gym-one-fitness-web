import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";

export function SignOutForm({ csrfToken }: { csrfToken: string }) {
  return (
    <form action="/auth/sign-out" method="post" className="mt-4">
      <input type="hidden" name="csrfToken" value={csrfToken} />
      <Button type="submit" variant="outline">
        Sign out
      </Button>
    </form>
  );
}

export function SignedOutPanel({
  title = "You’re signed out",
  description = "Sign in to view your account.",
  returnTo = "/account",
}: {
  title?: string;
  description?: string;
  returnTo?: string;
}) {
  return (
    <StatusMessage
      tone="status"
      title={title}
      description={description}
      action={
        <Button asChild>
          <a href={`/auth/sign-in?returnTo=${encodeURIComponent(returnTo)}`}>Sign in</a>
        </Button>
      }
    />
  );
}

export function AccountLoadedPanel({
  accountId,
  csrfToken,
}: {
  accountId: string;
  csrfToken: string;
}) {
  return (
    <section aria-labelledby="account-result-heading" className="flex flex-col gap-4">
      <StatusMessage
        tone="success"
        title="Account loaded"
        description="Signed in with the fictional Foundation account."
      />
      <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-4 sm:p-6">
        <p id="account-result-heading" className="type-label text-text">
          Account ID
        </p>
        <p className="type-body break-all font-mono text-text">{accountId}</p>
        <SignOutForm csrfToken={csrfToken} />
      </div>
    </section>
  );
}

export function AccessDeniedPanel({
  title = "You don’t have access to this account",
  description = "Your sign-in is valid, but this account cannot be viewed.",
  traceId,
  csrfToken,
}: {
  title?: string;
  description?: string;
  traceId?: string;
  csrfToken: string;
}) {
  return (
    <section className="flex flex-col gap-4">
      <StatusMessage tone="error" title={title} description={description} />
      {traceId ? (
        <p className="type-hint text-muted">
          Reference: <span className="break-all font-mono">{traceId}</span>
        </p>
      ) : null}
      <SignOutForm csrfToken={csrfToken} />
    </section>
  );
}

export function AccountUnavailablePanel({ csrfToken }: { csrfToken?: string }) {
  return (
    <section className="flex flex-col gap-4">
      <StatusMessage
        tone="error"
        title="We couldn’t load your account."
        description="Check your connection and try again."
        action={
          <Button asChild variant="outline">
            <a href="/account">Try again</a>
          </Button>
        }
      />
      {csrfToken ? <SignOutForm csrfToken={csrfToken} /> : null}
    </section>
  );
}

export function SessionUnavailablePanel() {
  return (
    <StatusMessage
      tone="error"
      title="We couldn’t check your session."
      description="Try again or sign in again to view your account."
      action={
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <a href="/account">Try again</a>
          </Button>
          <Button asChild>
            <a href="/auth/sign-in?returnTo=%2Faccount">Sign in</a>
          </Button>
        </div>
      }
    />
  );
}
