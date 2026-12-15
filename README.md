# Gym One Fitness · Web

One Next.js application will serve the public website and four portals. The repository is in planning. The source directory is a placeholder.

| Route on `gymonefitness.co.uk` | Planned use |
| --- | --- |
| `/admin` | Onboard staff and trainers, configure services and manage the gym |
| `/staff` | Operate reception, manage bookings and record attendance |
| `/trainer` | Schedule sessions and plan programmes for assigned customers |
| `/` | Replace the public website with gym information, services and joining options |
| `/account` | Manage personal bookings, membership, fitness and wellness records |

Essential administration will launch alongside the mobile app. Full staff and trainer portals follow, then the public replacement and customer portal. Advanced reporting follows those releases.

## Technology

Use Next.js App Router, React and TypeScript with Tailwind CSS, shadcn/ui and Lucide. Sign in through Duende IdentityServer at `auth.gymonefitness.co.uk`. The shared ASP.NET Core API at `api.gymonefitness.co.uk` enforces permissions and booking rules.

[Web plan](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/blob/main/web-application.md) · [Decision records](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/tree/main/architecture-decisions) · [Requirements](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/blob/main/requirements.md) · [Technology plan](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/blob/main/technology-planning.md) · [Shared API contracts](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/tree/main/contracts)

## Rights and permissions

All rights reserved. See [LICENSE](LICENSE). Commercial use and general
reuse require a separate written agreement with the relevant rights
holder. Third-party components retain their own terms. Public visibility
also remains subject to GitHub's platform terms.
