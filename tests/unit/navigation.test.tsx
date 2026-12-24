import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PortalNavigation } from "@/components/portal-navigation";
import { SkipLink } from "@/components/skip-link";
import { PORTALS } from "@/lib/portals";

describe("navigation components", () => {
  it("offers a skip link that targets the main content", () => {
    render(<SkipLink />);

    expect(screen.getByRole("link", { name: "Skip to main content" })).toHaveAttribute(
      "href",
      "#main-content",
    );
  });

  it("renders all portals and marks the current destination", () => {
    render(<PortalNavigation current="staff" />);

    const nav = screen.getByRole("navigation", { name: "Portal navigation" });
    expect(within(nav).getAllByRole("link")).toHaveLength(PORTALS.length);
    for (const portal of PORTALS) {
      const link = within(nav).getByRole("link", { name: portal.title });
      expect(link).toHaveAttribute("href", portal.href);
      if (portal.key === "staff") {
        expect(link).toHaveAttribute("aria-current", "page");
      } else {
        expect(link).not.toHaveAttribute("aria-current");
      }
    }
  });
});
