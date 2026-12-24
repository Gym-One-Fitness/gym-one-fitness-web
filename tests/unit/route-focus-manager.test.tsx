import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
}));

import { RouteFocusManager, resetRouteFocusManager } from "@/components/route-focus-manager";

describe("RouteFocusManager", () => {
  beforeEach(() => {
    resetRouteFocusManager();
    navigation.pathname = "/";
    document.body.innerHTML =
      '<main id="main-content" tabindex="-1"><h1 id="main-heading" tabindex="-1">Heading</h1></main>';
  });

  it("leaves initial page focus alone and focuses the heading on route change", async () => {
    const { rerender } = render(<RouteFocusManager />);
    expect(document.getElementById("main-heading")).not.toHaveFocus();

    navigation.pathname = "/account";
    rerender(<RouteFocusManager />);
    await waitFor(() => expect(document.getElementById("main-heading")).toHaveFocus());
  });

  it("falls back to main content when no heading is available", async () => {
    document.body.innerHTML = '<main id="main-content" tabindex="-1">Main</main>';
    const { rerender } = render(<RouteFocusManager />);
    navigation.pathname = "/unknown-route";
    rerender(<RouteFocusManager />);

    await waitFor(() => expect(document.getElementById("main-content")).toHaveFocus());
  });
});
