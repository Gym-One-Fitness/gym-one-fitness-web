export type PortalKey = "account" | "trainer" | "staff" | "admin";

export interface PortalDefinition {
  key: PortalKey;
  href: `/${PortalKey}`;
  title: string;
  audience: string;
  summary: string;
  plannedAreas: readonly string[];
}

export const PORTALS: readonly PortalDefinition[] = [
  {
    key: "account",
    href: "/account",
    title: "Customer account",
    audience: "Members and verified customers",
    summary:
      "Placeholder for personal bookings, membership details, fitness plans and wellness records.",
    plannedAreas: [
      "Membership and plan details",
      "Upcoming bookings and appointments",
      "Workout plans and private progress records",
    ],
  },
  {
    key: "trainer",
    href: "/trainer",
    title: "Trainer portal",
    audience: "Personal trainers",
    summary: "Placeholder for assigned customers, programmes, schedules and messages.",
    plannedAreas: [
      "Assigned customer directory",
      "Programme and template planning",
      "Appointments, availability and messaging",
    ],
  },
  {
    key: "staff",
    href: "/staff",
    title: "Staff portal",
    audience: "Reception and gym staff",
    summary: "Placeholder for reception, bookings, attendance and member support.",
    plannedAreas: [
      "Membership verification and check-in",
      "Bookings, classes and rosters",
      "Support tickets and equipment notes",
    ],
  },
  {
    key: "admin",
    href: "/admin",
    title: "Administration portal",
    audience: "Gym administrators",
    summary: "Placeholder for onboarding, gym configuration, services and schedules.",
    plannedAreas: [
      "Staff and trainer onboarding",
      "Memberships, services and timetables",
      "Access, reporting and content settings",
    ],
  },
];

export function getPortal(key: PortalKey): PortalDefinition {
  const portal = PORTALS.find((candidate) => candidate.key === key);
  if (!portal) {
    throw new Error(`Unknown portal: ${key}`);
  }
  return portal;
}
