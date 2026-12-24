import { Clock3 } from "lucide-react";

import { getPortal, type PortalKey } from "@/lib/portals";

export function PortalPlaceholder({ portal: portalKey }: { portal: PortalKey }) {
  const portal = getPortal(portalKey);

  return (
    <section
      aria-labelledby="placeholder-heading"
      className="rounded-lg border border-border bg-surface p-[16px] text-text sm:p-6"
    >
      <div className="type-hint flex items-center gap-2 font-medium text-muted">
        <Clock3 aria-hidden="true" className="size-4 shrink-0" />
        Placeholder content
      </div>
      <h2 id="placeholder-heading" className="type-label mt-3 text-text">
        Planned areas
      </h2>
      <p className="type-body mt-2 max-w-2xl text-muted">
        No operational forms, API requests or real customer data are connected in this scaffold.
      </p>
      <ul className="type-body mt-4 list-disc space-y-2 pl-[20px] text-text sm:pl-5">
        {portal.plannedAreas.map((area) => (
          <li key={area}>{area}</li>
        ))}
      </ul>
    </section>
  );
}
