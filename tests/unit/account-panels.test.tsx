import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  AccessDeniedPanel,
  AccountLoadedPanel,
  AccountUnavailablePanel,
  SessionUnavailablePanel,
  SignedOutPanel,
} from "@/components/account/account-panels";

const csrfToken = "fictional-csrf-token-with-at-least-32-characters";
const accountId = "01a27100-0000-7000-8000-000000000001";
const traceId = "fictional-trace-marker";

describe("account state panels", () => {
  it("shows an accessible signed-out action and safe sign-in return path", () => {
    render(<SignedOutPanel returnTo="/staff" description="Sign in to check access." />);
    expect(screen.getByText("You’re signed out")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/auth/sign-in?returnTo=%2Fstaff",
    );
  });

  it("shows the opaque account ID and a CSRF-protected sign-out form", () => {
    const { container } = render(<AccountLoadedPanel accountId={accountId} csrfToken={csrfToken} />);
    expect(screen.getByText("Account loaded")).toBeInTheDocument();
    expect(screen.getByText("Account ID")).toBeInTheDocument();
    expect(screen.getByText(accountId)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    const form = container.querySelector("form");
    expect(form).toHaveAttribute("method", "post");
    expect(form).toHaveAttribute("action", "/auth/sign-out");
    expect(container.querySelector('input[name="csrfToken"]')).toHaveValue(csrfToken);
    expect(container.innerHTML).not.toContain("accessToken");
    expect(container.innerHTML).not.toContain("refreshToken");
  });

  it("renders a generic denial with a safe trace reference and sign-out action", () => {
    render(<AccessDeniedPanel traceId={traceId} csrfToken={csrfToken} />);
    expect(screen.getByText("You don’t have access to this account")).toBeInTheDocument();
    expect(screen.getByText(traceId)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(screen.queryByText(accountId)).not.toBeInTheDocument();
  });

  it("offers retry and sign-out for account failures without exposing private data", () => {
    render(<AccountUnavailablePanel csrfToken={csrfToken} />);
    expect(screen.getByText("We couldn’t load your account.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Try again" })).toHaveAttribute("href", "/account");
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });

  it("offers retry and sign-in when the session store cannot be reached", () => {
    render(<SessionUnavailablePanel />);
    expect(screen.getByText("We couldn’t check your session.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Try again" })).toHaveAttribute("href", "/account");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/auth/sign-in?returnTo=%2Faccount",
    );
  });
});
