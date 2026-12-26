# Gym One Fitness · Web

The `dev` branch contains the internal v0.1 Foundation preview built with Next.js App Router. Anyone running it locally can open every portal. Route names, navigation and the fictional form on `/account` demonstrate the interface. They grant no access to real accounts or gym records. The existing public website is unchanged.

[Run locally](#install-and-run-locally) · [Keyboard walkthrough](#keyboard-walkthrough) · [Checks](#checks) · [Troubleshooting](#troubleshooting) · [Source map](#project-structure)

| Route on `gymonefitness.co.uk` | Current scaffold | Planned use |
| --- | --- | --- |
| `/` | Portal directory with placeholder links | Replace the public website with gym information, services and joining options in a later phase |
| `/account` | Customer layout, validation and retry previews | Manage personal bookings, membership, fitness and wellness records |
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
cp -n .env.example .env.local
npm run dev
```

Open <http://localhost:3000>. Run the commands from the repository root in a POSIX shell. `cp -n` leaves an existing `.env.local` untouched. On other platforms copy the example only if the destination is absent. Use fictional local values and a clean shell. The preview needs no running API or identity service.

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

[next.config.ts](next.config.ts) calls the [server configuration parser](src/config/env.ts). A successful check confirms the shape of the settings. It says nothing about service availability, client registration or session security. Keep secrets server-side and out of `NEXT_PUBLIC_` variables. See the [browser session decision](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/blob/main/architecture-decisions/0016-browser-sessions.md) for the intended sign-in boundary.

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

### Keyboard walkthrough

Start at `/` in a fresh tab. Use Tab and Shift+Tab to move, Enter to follow links and Space or Enter to activate buttons. Keep the focus indicator visible throughout.

| Action | Expected result |
| --- | --- |
| Press Tab, then Enter on **Skip to main content**. | Focus moves to the main region. The next Tab reaches **Open Customer account**. |
| Open the account. | The URL ends in `/account`, focus moves to **Customer account** and the navigation marks the current page. |
| Activate **Preview sign-in** with an empty field. Repeat with `not-an-email`. | Focus returns to **Email address**. The error changes from “Enter your email address” to “Enter a valid email address”. The invalid text remains editable. |
| Enter `member@example.test` and submit. | **Preview complete** explains that no sign-in request was sent. The separate retry example still shows its own error. |
| Activate **Try again** in the retry example. | The button disappears and **Preview loaded** receives focus. Neither example creates a session or writes to the API. |
| Follow **Back to portal directory**. Repeat the journey using browser Back. | Focus returns to the original directory link. For an unknown path such as `/missing`, use the link on **Page not found** to recover. |

Repeat in both colour schemes. At a 320 CSS pixel viewport, enlarge the text to 200% and check for clipped labels, obscured focus or sideways scrolling. Also test browser zoom and listen with a screen reader. Record the browser, assistive technology, settings, focus order and actual announcements. The [Playwright tests](tests/e2e/portal-smoke.spec.ts) change the root font size, inspect the page and measure targets. Speech and full browser zoom need separate observations.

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
| `node --test .github/scripts/check-pr.test.mjs` | Pull request evidence checker tests |

Before the first Playwright run on a new machine, install the browser:

```sh
npx playwright install chromium
npm run test:e2e
```

Run `npm run check`, `npm run build` and `npm run test:e2e` separately. The [Vitest suite](tests/unit) includes configuration failures, token contrast, components, loading and error states. The [hosted workflow](.github/workflows/engineering.yml) checks pull request evidence. Record the application results separately until [web #5](https://github.com/Gym-One-Fitness/gym-one-fitness-web/issues/5) provides hosted application checks. See the [engineering handoff](.github/ENGINEERING.md) and [repository instructions](AGENTS.md).

## Troubleshooting

| Symptom | Action |
| --- | --- |
| `Invalid server configuration` | Compare only the reported names with the table above. Check URL schemes and session key length. Correct the local settings and restart Next.js. Keep values out of issue reports. |
| Playwright runs against the wrong build or cannot start Next.js | Stop your other development server for this checkout. Check that `127.0.0.1:3100` is free. [Playwright](playwright.config.ts) can reuse an existing server outside CI. Its own server uses `.env.example` with process variables taking precedence. |
| Chromium executable is missing | Run `npx playwright install chromium` from this checkout after `npm ci`. The installed browser must match the locked Playwright version. |
| A production build succeeds but sign-in still shows a preview | This is expected. [Web #4](https://github.com/Gym-One-Fitness/gym-one-fitness-web/issues/4) owns the server session and generated [account client](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/blob/main/contracts/README.md#foundation-account-read). Permission and sign-out tests need that integration. |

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
