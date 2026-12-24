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

  it("keeps focus, prevents repeat activation and exposes busy and disabled states", () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Saving</Button>);
    const button = screen.getByRole("button", { name: "Saving" });
    button.focus();
    expect(button).toHaveFocus();

    rerender(
      <Button onClick={onClick} busy>
        Saving
      </Button>,
    );

    expect(button).toHaveFocus();
    expect(button).not.toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(button).toHaveFocus();

    rerender(
      <Button onClick={onClick} disabled>
        Saving
      </Button>,
    );
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toHaveAttribute("aria-busy");
  });

  it("prevents a busy asChild link from activating", () => {
    const onClick = vi.fn();
    render(
      <Button asChild busy>
        <a href="#preview" onClick={onClick}>
          Open preview
        </a>
      </Button>,
    );

    const link = screen.getByRole("link", { name: "Open preview" });
    expect(link).toHaveAttribute("aria-disabled", "true");
    expect(link).toHaveAttribute("aria-busy", "true");
    expect(fireEvent.click(link)).toBe(false);
    expect(onClick).not.toHaveBeenCalled();
  });
});
