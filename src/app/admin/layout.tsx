import type { Metadata } from "next";
import type { ReactNode } from "react";

import { PortalShell } from "@/components/portal-shell";

export const metadata: Metadata = {
  title: "Administration portal",
  description: "Placeholder administration portal for the Gym One Fitness web shell.",
};

export default function AdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <PortalShell portal="admin">{children}</PortalShell>;
}
