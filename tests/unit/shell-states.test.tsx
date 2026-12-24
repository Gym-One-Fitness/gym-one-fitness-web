import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import ErrorPage from "@/app/error";
import Loading from "@/app/loading";
import NotFound from "@/app/not-found";

describe("shell states", () => {
  it("announces the loading state politely", () => {
    render(<Loading />);

    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("Loading the portal shell…");
  });

  it("renders the unknown-route fallback with a directory back link", () => {
    const { container } = render(<NotFound />);

    expect(screen.getByText("404")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to portal directory" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(container.querySelectorAll("form")).toHaveLength(0);
  });

  it("renders a generic error state and retries without leaking error details", () => {
    const reset = vi.fn();
    const privateMarker = "fictional-private-error-marker";

    render(<ErrorPage error={new Error(privateMarker)} reset={reset} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "We could not load this portal view" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/no account data was changed/i)).toBeInTheDocument();
    expect(screen.queryByText(privateMarker)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to portal directory" })).toHaveAttribute(
      "href",
      "/",
    );

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
