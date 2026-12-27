import { ArrowRight, ClipboardCheck, Dumbbell, Settings2, UserRound } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { PORTALS, type PortalKey } from "@/lib/portals";

const portalIcons: Record<PortalKey, typeof UserRound> = {
  account: UserRound,
  trainer: Dumbbell,
  staff: ClipboardCheck,
  admin: Settings2,
};

export default function HomePage() {  
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto max-w-5xl px-[16px] py-8 sm:px-6 sm:py-12"
    >
      <header className="max-w-3xl">
        <p className="type-hint font-medium uppercase tracking-wide text-muted">
          Internal preview · v0.1 Foundation
        </p>
        <h1 id="main-heading" tabIndex={-1} className="type-heading mt-2 text-text">
          Gym One Fitness web portal shell
        </h1>
        <p className="type-body mt-3 text-muted">
          This internal preview provides the four portal shells for testing. The customer account
          supports local OIDC sign-in and an opaque account identifier when configured; staff,
          trainer and administration workflows remain placeholders.
        </p>
      </header>

      <section aria-labelledby="portals-heading" className="mt-8">
        <h2 id="portals-heading" className="type-label text-text">
          Planned portals
        </h2>
        <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {PORTALS.map((portal) => {
            const Icon = portalIcons[portal.key];
            return (
              <li key={portal.key} className="min-w-0">
                <article className="flex h-full min-w-0 flex-col rounded-lg border border-border bg-surface p-[16px] text-text sm:p-6">
                  <div className="type-hint flex items-center gap-2 font-medium text-muted">
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    {portal.audience}
                  </div>
                  <h3 className="type-label mt-3 text-text">{portal.title}</h3>
                  <p className="type-body mt-2 flex-1 text-muted">{portal.summary}</p>
                  <div className="mt-4">
                    <Button asChild className="w-full sm:w-auto">
                      <Link href={portal.href} data-portal-trigger={portal.key}>
                        Open {portal.title}
                        <ArrowRight aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="type-hint mt-8 max-w-3xl text-muted">
        Non-production routes. Do not enter real customer, health or payment information.
      </p>
    </main>
  );
}
