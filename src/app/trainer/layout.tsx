import type { Metadata } from "next";
import type { ReactNode } from "react";

import { PortalShell } from "@/components/portal-shell";

export const metadata: Metadata = {
  title: "Trainer portal",
  description: "Placeholder personal trainer portal for the Gym One Fitness web shell.",
};

export default function TrainerLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <PortalShell portal="trainer">{children}</PortalShell>;
}
