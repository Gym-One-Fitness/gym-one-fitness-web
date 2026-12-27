import { Check } from "lucide-react";
import Link from "next/link";

import { PORTALS, type PortalKey } from "@/lib/portals";
import { cn } from "@/lib/utils";

export function PortalNavigation({ current }: { current: PortalKey }) {
  return (
    <nav aria-label="Portal navigation" className="border-t border-border pt-2">
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {PORTALS.map((portal) => {
          const isCurrent = portal.key === current;
          return (
            <li key={portal.key} className="min-w-0 max-w-full">
              <Link
                href={portal.href}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "type-label min-target inline-flex max-w-full min-w-0 flex-wrap items-center gap-1.5 rounded-md px-1 underline-offset-4 [overflow-wrap:anywhere]",
                  isCurrent
                    ? "font-bold text-text no-underline"
                    : "text-action underline hover:text-pressed",
                )}
              >
                {isCurrent ? <Check aria-hidden="true" className="size-4 shrink-0" /> : null}
                {portal.title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
