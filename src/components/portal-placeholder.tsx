import { Clock3 } from "lucide-react";

import { getPortal, type PortalKey } from "@/lib/portals";

export function PortalPlaceholder({ portal: portalKey }: { portal: PortalKey }) {
  const portal = getPortal(portalKey);

  return (
    <section
      aria-labelledby="placeholder-heading"
      className="rounded-xl border border-border bg-card p-6 text-card-foreground"
    >
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Clock3 aria-hidden="true" className="size-4" />
        Placeholder content
      </div>
      <h2 id="placeholder-heading" className="mt-3 text-xl font-semibold tracking-tight">
        Planned areas
      </h2>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        This scaffold contains no operational forms, API requests or real customer data.
      </p>
      <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-foreground">
        {portal.plannedAreas.map((area) => (
          <li key={area}>{area}</li>
        ))}
      </ul>
    </section>
  );
}
