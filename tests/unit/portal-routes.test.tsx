import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import AccountLayout from "@/app/account/layout";
import AdminLayout from "@/app/admin/layout";
import HomePage from "@/app/page";
import StaffLayout from "@/app/staff/layout";
import TrainerLayout from "@/app/trainer/layout";
import { AccountPreviewContent } from "@/components/account-preview-content";
import { PortalPlaceholder } from "@/components/portal-placeholder";
import { PORTALS } from "@/lib/portals";

const portalScenarios = [
  {
    key: "account",
    title: "Customer account",
    href: "/account",
    area: "Membership and plan details",
    hasPreviewForm: true,
    render: () => (
      <AccountLayout>
        <AccountPreviewContent />
      </AccountLayout>
    ),
  },
  {
    key: "trainer",
    title: "Trainer portal",
    href: "/trainer",
    area: "Programme and template planning",
    hasPreviewForm: false,
    render: () => (
      <TrainerLayout>
        <PortalPlaceholder portal="trainer" />
      </TrainerLayout>
    ),
  },
  {
    key: "staff",
    title: "Staff portal",
    href: "/staff",
    area: "Membership verification and check-in",
    hasPreviewForm: false,
    render: () => (
      <StaffLayout>
        <PortalPlaceholder portal="staff" />
      </StaffLayout>
    ),
  },
  {
    key: "admin",
    title: "Administration portal",
    href: "/admin",
    area: "Staff and trainer onboarding",
    hasPreviewForm: false,
    render: () => (
      <AdminLayout>
        <PortalPlaceholder portal="admin" />
      </AdminLayout>
    ),
  },
] as const;

describe("portal routes", () => {
  it("renders the directory with a link to each portal and no forms", () => {
    const { container } = render(<HomePage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Gym One Fitness web portal shell" }),
    ).toBeInTheDocument();
    for (const portal of PORTALS) {
      expect(screen.getByRole("link", { name: `Open ${portal.title}` })).toHaveAttribute(
        "href",
        portal.href,
      );
    }
    expect(container.querySelectorAll("form")).toHaveLength(0);
    expect(container.querySelectorAll("input, textarea, select")).toHaveLength(0);
  });

  for (const scenario of portalScenarios) {
    it(`renders the ${scenario.href} layout with placeholder content and a directory back link`, () => {
      const { container } = render(scenario.render());

      expect(
        screen.getByRole("heading", { level: 1, name: scenario.title }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Back to portal directory" }),
      ).toHaveAttribute("href", "/");
      expect(screen.getAllByRole("link", { name: "Back to portal directory" })).toHaveLength(1);
      expect(screen.getByRole("heading", { level: 2, name: "Planned areas" })).toBeInTheDocument();
      expect(screen.getByText(scenario.area)).toBeInTheDocument();
      expect(screen.getByText(/no operational forms, API requests or real customer data/i)).toBeInTheDocument();
      expect(container.querySelectorAll("form")).toHaveLength(scenario.hasPreviewForm ? 1 : 0);
      expect(container.querySelectorAll("input, textarea, select")).toHaveLength(
        scenario.hasPreviewForm ? 1 : 0,
      );

      if (scenario.hasPreviewForm) {
        expect(screen.getByLabelText("Email address")).toHaveAttribute("type", "email");
        expect(container.querySelectorAll('input[type="password"]')).toHaveLength(0);
        expect(screen.getByRole("button", { name: "Preview sign-in" })).toBeInTheDocument();
      }
    });
  }
});
