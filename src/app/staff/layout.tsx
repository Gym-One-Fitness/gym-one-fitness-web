import type { Metadata } from "next";
import type { ReactNode } from "react";

import { PortalShell } from "@/components/portal-shell";

export const metadata: Metadata = {
  title: "Staff portal",
  description: "Placeholder staff and reception portal for the Gym One Fitness web shell.",
};

export default function StaffLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <PortalShell portal="staff">{children}</PortalShell>;
}
