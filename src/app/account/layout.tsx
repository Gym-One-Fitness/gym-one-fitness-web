import type { Metadata } from "next";
import type { ReactNode } from "react";

import { PortalShell } from "@/components/portal-shell";

export const metadata: Metadata = {
  title: "Customer account",
  description: "Placeholder customer account portal for the Gym One Fitness web shell.",
};

export default function AccountLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <PortalShell portal="account">{children}</PortalShell>;
}
