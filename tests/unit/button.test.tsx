import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Button } from "@/components/ui/button";

describe("Button", () => {
  it("renders an accessible button and handles activation", () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Preview sign-in</Button>);

    const button = screen.getByRole("button", { name: "Preview sign-in" });
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("exposes busy and disabled states without allowing repeat activation", () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <Button onClick={onClick} busy>
        Saving
      </Button>,
    );

    const busyButton = screen.getByRole("button", { name: "Saving" });
    expect(busyButton).toBeDisabled();
    expect(busyButton).toHaveAttribute("aria-busy", "true");
    expect(busyButton.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    fireEvent.click(busyButton);
    expect(onClick).not.toHaveBeenCalled();

    rerender(
      <Button onClick={onClick} disabled>
        Saving
      </Button>,
    );
    expect(screen.getByRole("button", { name: "Saving" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Saving" })).not.toHaveAttribute("aria-busy");
  });
});
