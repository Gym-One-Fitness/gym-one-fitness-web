import { ArrowLeft, Dumbbell } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { PortalNavigation } from "@/components/portal-navigation";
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
    <div className="min-h-screen bg-canvas text-text">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link href="/" className="type-label min-target inline-flex items-center gap-2 text-text">
              <Dumbbell aria-hidden="true" className="size-5 shrink-0" />
              Gym One Fitness
            </Link>
            <span className="type-hint rounded-full border border-border bg-canvas px-3 py-1 text-muted">
              {portal.audience}
            </span>
          </div>
          <PortalNavigation current={portal.key} />
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10"
      >
        <nav aria-label="Back navigation" className="mb-6">
          <Button asChild variant="link" size="sm">
            <Link href="/">
              <ArrowLeft aria-hidden="true" />
              Back to portal directory
            </Link>
          </Button>
        </nav>

        <p className="type-hint font-medium uppercase tracking-wide text-muted">
          Portal placeholder
        </p>
        <h1
          id="main-heading"
          tabIndex={-1}
          className="type-heading mt-2 text-text focus:outline-none"
        >
          {portal.title}
        </h1>
        <p className="type-body mt-3 max-w-2xl text-muted">{portal.summary}</p>

        <div className="mt-8">{children}</div>

        <p className="type-hint mt-8 max-w-3xl text-muted">
          This is a fictional internal preview. Sign-in, shared API data and operational
          workflows are not connected yet.
        </p>
      </main>
    </div>
  );
}
