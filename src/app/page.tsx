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
    <main id="main-content" className="mx-auto max-w-5xl px-6 py-12">
      <header className="max-w-3xl">
        <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Internal preview · v0.1 Foundation
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          Gym One Fitness web portal shell
        </h1>
        <p className="mt-3 text-base text-muted-foreground">
          This fictional scaffold provides the four portal placeholders for internal testing.
          Sign-in, API data and operational workflows are not connected yet.
        </p>
      </header>

      <section aria-labelledby="portals-heading" className="mt-10">
        <h2 id="portals-heading" className="text-xl font-semibold tracking-tight">
          Planned portals
        </h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2">
          {PORTALS.map((portal) => {
            const Icon = portalIcons[portal.key];
            return (
              <li key={portal.key}>
                <article className="flex h-full flex-col rounded-xl border border-border bg-card p-6 text-card-foreground">
                  <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                    <Icon aria-hidden="true" className="size-4" />
                    {portal.audience}
                  </div>
                  <h3 className="mt-3 text-lg font-semibold tracking-tight">{portal.title}</h3>
                  <p className="mt-2 flex-1 text-sm text-muted-foreground">{portal.summary}</p>
                  <div className="mt-5">
                    <Button asChild className="w-full sm:w-auto">
                      <Link href={portal.href}>
                        Open {portal.title} portal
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

      <p className="mt-10 max-w-3xl text-sm text-muted-foreground">
        Placeholder routes only. Do not enter real customer, health or payment information.
      </p>
    </main>
  );
}
