import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { StatusMessage } from "@/components/ui/status-message";

describe("StatusMessage", () => {
  it("announces loading and success states politely", () => {
    const { rerender } = render(
      <StatusMessage busy tone="status" title="Loading the portal shell…" />,
    );

    const loading = screen.getByRole("status");
    expect(loading).toHaveAttribute("aria-live", "polite");
    expect(loading).toHaveAttribute("aria-busy", "true");
    expect(loading).toHaveTextContent("Loading the portal shell…");
    expect(loading.querySelector("svg")).toHaveAttribute("aria-hidden", "true");

    rerender(
      <StatusMessage
        tone="success"
        title="Preview complete"
        description="No request was sent."
      />,
    );
    const success = screen.getByRole("status");
    expect(success).toHaveTextContent("Preview complete");
    expect(success).toHaveTextContent("No request was sent.");
    expect(success).not.toHaveAttribute("aria-busy");
  });

  it("announces errors assertively and renders the retry action", () => {
    const onRetry = vi.fn();
    render(
      <StatusMessage
        tone="error"
        title="We couldn’t load the preview."
        description="Check your connection and try again."
        action={<button onClick={onRetry}>Try again</button>}
      />,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveAttribute("aria-live", "assertive");
    expect(alert).toHaveTextContent("We couldn’t load the preview.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
