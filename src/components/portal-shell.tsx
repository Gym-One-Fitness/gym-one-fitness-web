import { ArrowLeft, Dumbbell } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { getPortal, type PortalKey } from "@/lib/portals";

export function PortalShell({
  portal: portalKey,
  children,
}: {
  portal: PortalKey;
  children: ReactNode;
}) {
  const portal = getPortal(portalKey);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-sm font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <Dumbbell aria-hidden="true" className="size-5" />
            Gym One Fitness
          </Link>
          <span className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-muted-foreground">
            {portal.audience}
          </span>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-5xl px-6 py-10">
        <nav aria-label="Back navigation" className="mb-6">
          <Button asChild variant="ghost" size="sm">
            <Link href="/">
              <ArrowLeft aria-hidden="true" />
              Back to portal directory
            </Link>
          </Button>
        </nav>

        <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Portal placeholder
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{portal.title}</h1>
        <p className="mt-3 max-w-2xl text-base text-muted-foreground">{portal.summary}</p>

        <div className="mt-8">{children}</div>

        <p className="mt-8 max-w-3xl text-sm text-muted-foreground">
          This is a fictional internal preview. Sign-in, shared API data and operational
          workflows are not connected yet.
        </p>
      </main>
    </div>
  );
}
