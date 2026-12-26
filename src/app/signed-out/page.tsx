import Link from "next/link";
import type { Metadata } from "next";

import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";

export const metadata: Metadata = {
  title: "Signed out",
};

export default async function SignedOutPage({
  searchParams,
}: {
  searchParams: Promise<{ revocation?: string | string[] }>;
}) {
  const params = await searchParams;
  const unconfirmed = params.revocation === "unconfirmed";

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-3xl items-center px-[16px] py-12 sm:px-6"
    >
      <div className="flex w-full flex-col gap-4">
        <p className="type-hint font-medium uppercase tracking-wide text-muted">Signed out</p>
        <h1 id="main-heading" tabIndex={-1} className="type-heading text-text">
          You’re signed out
        </h1>
        <StatusMessage
          tone={unconfirmed ? "error" : "status"}
          title={unconfirmed ? "Signed out on this device" : "You’re signed out"}
          description={
            unconfirmed
              ? "Your local session has been cleared, but remote sign-out could not be confirmed."
              : "Sign in again to view your account."
          }
          action={
            <Button asChild>
              <a href="/auth/sign-in?returnTo=%2Faccount">Sign in</a>
            </Button>
          }
        />
        <p className="type-body text-muted">
          <Link href="/" className="text-action underline underline-offset-4">
            Back to portal directory
          </Link>
        </p>
      </div>
    </main>
  );
}
