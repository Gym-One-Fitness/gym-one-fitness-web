import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TextField } from "@/components/ui/text-field";

describe("TextField", () => {
  it("associates the label, hint and entered value with the input", () => {
    const onChange = vi.fn();
    render(
      <TextField
        label="Email address"
        hint="Use a fictional address."
        value=""
        onChange={onChange}
      />,
    );

    const input = screen.getByLabelText("Email address");
    const hint = screen.getByText("Use a fictional address.");
    expect(input).toHaveAttribute("aria-describedby", hint.id);
    expect(input).not.toHaveAttribute("aria-invalid");

    fireEvent.change(input, { target: { value: "member@example.test" } });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("announces an error and links it to the invalid field without hiding the hint", () => {
    render(
      <TextField
        label="Email address"
        hint="Use a fictional address."
        error="Enter your email address"
        readOnly
        value=""
      />,
    );

    const input = screen.getByLabelText("Email address");
    const error = screen.getByRole("alert");
    const hint = screen.getByText("Use a fictional address.");
    expect(error).toHaveTextContent("Enter your email address");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", `${hint.id} ${error.id}`);
  });
});
