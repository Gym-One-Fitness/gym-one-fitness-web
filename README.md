# Gym One Fitness · Web

Next.js App Router scaffold for the internal web portal shell. The app is a fictional internal preview for the v0.1 Foundation milestone. It is not connected to sign-in, the shared API or production data, and it does not change the live public website.

| Route on `gymonefitness.co.uk` | Current scaffold | Planned use |
| --- | --- | --- |
| `/` | Portal directory with placeholder links | Replace the public website with gym information, services and joining options in a later phase |
| `/account` | Placeholder layout and content | Manage personal bookings, membership, fitness and wellness records |
| `/trainer` | Placeholder layout and content | Schedule sessions and plan programmes for assigned customers |
| `/staff` | Placeholder layout and content | Operate reception, manage bookings and record attendance |
| `/admin` | Placeholder layout and content | Onboard staff and trainers, configure services and manage the gym |

Essential administration will launch alongside the mobile app. Full staff and trainer portals follow, then the public replacement and customer portal. Advanced reporting follows those releases.

## Technology

Use Next.js App Router, React and TypeScript with Tailwind CSS, shadcn/ui conventions and Lucide. The planned sign-in provider is Duende IdentityServer at `auth.gymonefitness.co.uk`; the shared ASP.NET Core API at `api.gymonefitness.co.uk` enforces permissions and booking rules. The scaffold includes Vitest with React Testing Library and a Playwright smoke suite.

[Web plan](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/blob/main/web-application.md) · [Decision records](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/tree/main/architecture-decisions) · [Requirements](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/blob/main/requirements.md) · [Technology plan](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/blob/main/technology-planning.md) · [Shared API contracts](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/tree/main/contracts)

## Requirements

- Node.js 22.13 or newer
- npm 10 or newer (the repository commits `package-lock.json`)
- No production credentials or real customer, health or payment information

## Install and run locally

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open <http://localhost:3000>. `npm ci` installs the exact locked dependency versions. `.env.local` is ignored by Git; `.env.example` contains fictional local values only.

### Required configuration

The server validates configuration when it starts. Missing or invalid values stop startup with an error that names the affected variables but does not print their values. Copy `.env.example` to `.env.local` for local work and replace the values with protected staging settings when a deployment is configured.

| Variable | Purpose |
| --- | --- |
| `API_ORIGIN` | Planned origin of the shared API; must be an `http` or `https` URL |
| `OIDC_ISSUER` | Planned Duende IdentityServer issuer URL |
| `OIDC_CLIENT_ID` | Planned web OIDC client identifier |
| `OIDC_REDIRECT_URI` | Planned browser callback URL |
| `OIDC_POST_LOGOUT_REDIRECT_URI` | Planned signed-out callback URL |
| `OIDC_CLIENT_SECRET` | Planned server-side client secret; keep it restricted to the web server |
| `SESSION_KEY` | Planned server session key; must contain at least 32 characters |

Sign-in and API calls are not connected in this ticket. The variables are validated now so the shell fails clearly when configuration is missing.

## Production build

```sh
npm run build
npm run start
```

Provide the environment variables through `.env.local` or the process environment before building and starting. The production build uses the same required configuration validation.

## Checks

| Command | Purpose |
| --- | --- |
| `npm run lint` | ESLint with the Next.js Core Web Vitals and TypeScript rules |
| `npm run typecheck` | TypeScript check without emitting files |
| `npm test` | Vitest route, configuration and state tests with React Testing Library |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:e2e` | Playwright smoke tests against the development server |
| `npm run check` | Lint, typecheck and unit tests |
| `npm run build` | Production build |

Before the first Playwright run on a new machine, install the browser:

```sh
npx playwright install chromium
npm run test:e2e
```

The Playwright configuration loads the fictional `.env.example` values for its development server and checks direct navigation to every portal, back navigation, the 404 fallback and the absence of forms. Vitest covers server configuration validation plus the loading, error and not-found states.

## Project structure

- `src/app` — App Router layout, directory page, loading/error/not-found states and the four portal layouts and pages.
- `src/components` — shared portal shell, placeholder content and the shadcn/ui-style button primitive.
- `src/lib` — portal route definitions and the `cn` utility.
- `src/config` — required server environment validation.
- `tests/unit` — Vitest and React Testing Library tests.
- `tests/e2e` — Playwright direct-navigation smoke tests.

## Scope and limitations

This scaffold has no sign-in flow, generated API client, operational forms, persistent data or deployment workflow. Those belong to follow-up tickets: responsive component work in #3, OIDC and generated account client in #4, and automated checks with staging deployment in #5. Keep all sample content fictional.

## Rights and permissions

All rights reserved. See [LICENSE](LICENSE). Commercial use and general
reuse require a separate written agreement with the relevant rights
holder. Third-party components retain their own terms. Public visibility
also remains subject to GitHub's platform terms.
