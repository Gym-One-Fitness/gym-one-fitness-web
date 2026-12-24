import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AccessibilityPreview } from "@/components/accessibility-preview";

describe("AccessibilityPreview", () => {
  it("announces validation errors, focuses the field and preserves the value", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    render(<AccessibilityPreview />);

    const input = screen.getByLabelText("Email address");
    const submit = screen.getByRole("button", { name: "Preview sign-in" });
    fireEvent.click(submit);

    expect(await screen.findByText("Enter your email address")).toHaveAttribute("role", "alert");
    await waitFor(() => expect(input).toHaveFocus());
    expect(input).toHaveAttribute("aria-invalid", "true");

    fireEvent.change(input, { target: { value: "not-an-email" } });
    fireEvent.click(submit);

    expect(await screen.findByText("Enter a valid email address")).toHaveAttribute("role", "alert");
    expect(input).toHaveValue("not-an-email");
    await waitFor(() => expect(input).toHaveFocus());

    fireEvent.change(input, { target: { value: "member@example.test" } });
    fireEvent.click(submit);

    expect(await screen.findByText("Preview complete")).toBeInTheDocument();
    expect(screen.getByText(/No sign-in request was sent/i)).toBeInTheDocument();
    expect(screen.queryByText("Enter a valid email address")).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("moves focus to the result after a retry and removes the retry action", async () => {
    render(<AccessibilityPreview />);

    expect(screen.getByRole("alert")).toHaveTextContent("We couldn’t load the preview.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    const result = await screen.findByText("Preview loaded");
    await waitFor(() => expect(result).toHaveFocus());
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });
});
