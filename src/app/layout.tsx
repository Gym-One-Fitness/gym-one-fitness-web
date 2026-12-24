import type { Metadata } from "next";
import type { ReactNode } from "react";

import { RouteFocusManager } from "@/components/route-focus-manager";
import { SkipLink } from "@/components/skip-link";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Gym One Fitness · Portal shell",
    template: "%s · Gym One Fitness",
  },
  description:
    "Internal scaffold for the Gym One Fitness customer, trainer, staff and administration portals.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en-GB">
      <body>
        <SkipLink />
        <RouteFocusManager />
        {children}
      </body>
    </html>
  );
}
