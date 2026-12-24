# Gym One Fitness · Web

Next.js App Router scaffold for the internal web portal shell. The app is a fictional internal preview for the v0.1 Foundation milestone. It is not connected to sign-in, the shared API or production data, and it does not change the live public website. A fictional, non-submitting form and retry preview on `/account` demonstrate component behaviour and validation without making network requests or storing data.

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

## Shared design and accessibility

The proposed foundation tokens from [docs #5](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/issues/5) are copied to `src/ui/tokens.json` from `design/tokens.json` and mapped to CSS variables in `src/app/globals.css`. The palette follows the system light/dark appearance; type, spacing, 48px interaction targets and the 3px focus ring with a 3px offset use the shared token names. Brand approval and docs #5 remain open.

Reusable components in `src/components` implement the foundation behaviour:

- `PortalNavigation` shows the current destination with `aria-current="page"`, a check icon and a bold label, and wraps on narrow screens.
- `SkipLink` and `RouteFocusManager` provide a skip link to `#main-content`, move focus to the destination heading after client-side navigation, restore focus to the originating portal trigger when returning to the directory, survive full-load 404 returns, and leave initial page focus alone. Programmatically focused headings and results show the focus ring.
- `Button` exposes visible labels, 48px minimum targets and busy/disabled states. Busy controls keep keyboard focus, mark `aria-disabled`/`aria-busy`, show a non-colour busy indicator and block repeat activation; native `disabled` is reserved for explicitly disabled controls.
- `TextField` keeps labels above inputs, links hints and errors with `aria-describedby`, exposes `aria-invalid` and announces validation errors with `role="alert"`.
- `StatusMessage` announces loading, success and error states politely or assertively, hides decorative icons without marking the live region busy, and supports an accessible retry action. The retry preview moves focus to the result heading when the action is replaced.
- `AccessibilityPreview` on `/account` contains only fictional data and local client-side validation using React Hook Form and Zod. It never calls the API or stores input.

At 200% text size and a 320px viewport the shell wraps without horizontal scrolling across its routes, and controls keep readable wrapping. Automated checks cover token contrast, 48px targets, focus rings, keyboard navigation, validation and retry announcements; record browser and assistive-technology checks separately.

## Checks

| Command | Purpose |
| --- | --- |
| `npm run lint` | ESLint with the Next.js Core Web Vitals and TypeScript rules |
| `npm run typecheck` | TypeScript check without emitting files |
| `npm test` | Vitest token/contrast, component, configuration and route tests with React Testing Library |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:e2e` | Playwright keyboard, focus, responsive, theme, form and route smoke tests |
| `npm run check` | Lint, typecheck and unit tests |
| `npm run build` | Production build |

Before the first Playwright run on a new machine, install the browser:

```sh
npx playwright install chromium
npm run test:e2e
```

The Playwright configuration loads the fictional `.env.example` values for its development server and checks direct navigation to every portal, back navigation, the 404 fallback, keyboard-only navigation and focus, light/dark appearance, 320px/200% text reflow, the fictional form validation and retry feedback. Vitest covers server configuration validation, shared token contrast, components, loading/error/not-found states and route focus management.

## Project structure

- `src/app` — App Router layout, directory page, loading/error/not-found states and the four portal layouts and pages.
- `src/components` — shared portal shell, navigation, skip link, focus manager, accessibility preview and shadcn/ui-style primitives (`button`, `text-field`, `status-message`).
- `src/lib` — portal route definitions and the `cn` utility.
- `src/config` — required server environment validation.
- `src/ui` — shared design tokens copied from the docs design proposal.
- `tests/unit` — Vitest and React Testing Library tests.
- `tests/e2e` — Playwright keyboard, accessibility, responsive and direct-navigation tests.

## Scope and limitations

This scaffold has no real sign-in flow, generated API client, persistent data or deployment workflow. The form and retry controls on `/account` are fictional component previews only. Those follow-ups belong to tickets #4 and #5. Keep all sample content fictional. Documentation-only design decisions from docs #5 and manual screen-reader checks remain separate from automated tests.

## Rights and permissions

All rights reserved. See [LICENSE](LICENSE). Commercial use and general
reuse require a separate written agreement with the relevant rights
holder. Third-party components retain their own terms. Public visibility
also remains subject to GitHub's platform terms.
