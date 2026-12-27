# Gym One Fitness · Web

The `dev` branch contains the internal v0.1 Foundation web application built with Next.js App Router. By default it preserves the fictional local preview: anyone running it locally can open every portal and try the accessible form on `/account`. Setting `WEB_PREVIEW_MODE=false` enables the confidential OIDC sign-in boundary, encrypted PostgreSQL session store and generated account client for the fictional Foundation Customer. Staff, trainer and administration portals remain access-controlled placeholders and grant no role or data access. None of this is a live Test or production deployment.

[Run locally](#install-and-run-locally) · [Local sign-in fixtures](#local-oidc-and-account-fixtures) · [Configuration](#required-configuration) · [Account client](#approved-contract-and-generated-client) · [Session store](#session-store-and-rollback) · [CI and Test deployment](#ci-container-and-test-deployment) · [Keyboard walkthrough](#keyboard-walkthrough) · [Checks](#checks) · [Troubleshooting](#troubleshooting) · [Source map](#project-structure)

| Route on `gymonefitness.co.uk` | Current scaffold | Planned use |
| --- | --- | --- |
| `/` | Portal directory with placeholder links | Replace the public website with gym information, services and joining options in a later phase |
| `/account` | Customer OIDC account view in real mode; fictional preview and accessible form in preview mode | Manage personal bookings, membership, fitness and wellness records |
| `/trainer` | Access-controlled placeholder | Schedule sessions and plan programmes for assigned customers |
| `/staff` | Access-controlled placeholder | Operate reception, manage bookings and record attendance |
| `/admin` | Access-controlled placeholder | Onboard staff and trainers, configure services and manage the gym |

Essential administration will launch alongside the mobile app. Full staff and trainer portals follow, then the public replacement and customer portal. Advanced reporting follows those releases.

## Technology

Use Next.js 16.5.3 App Router, React and TypeScript with Tailwind CSS, shadcn/ui conventions and Lucide. The planned sign-in provider is Duende IdentityServer at `auth.gymonefitness.co.uk`; the shared ASP.NET Core API at `api.gymonefitness.co.uk` enforces permissions and booking rules.

Web #4 pins `openid-client` 6.9.1 for server-side discovery, authorisation code + PKCE, issuer/state/nonce validation, refresh and revocation; `jose` 6.3.1 for authenticated session encryption; and `pg` 8.23.1 for PostgreSQL access. `server-only` guards the server modules. The scaffold includes Vitest with React Testing Library, Playwright smoke tests and isolated local identity, API and PostgreSQL fixtures.

[Web plan](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/blob/main/web-application.md) · [Decision records](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/tree/main/architecture-decisions) · [Requirements](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/blob/main/requirements.md) · [Technology plan](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/blob/main/technology-planning.md) · [Shared API contracts](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/tree/main/contracts)

## Requirements

- Node.js 22.13 or newer (CI pins Node 22.21.0; verified locally with Node 22.21.0 and npm 10.9.4)
- npm 10 or newer (the repository commits `package-lock.json`)
- Docker for the production image and disposable PostgreSQL fixture (`postgres:18.6-bookworm`, Node image `node:22.21.0-bookworm-slim`)
- Chromium for Playwright browser checks (`npx playwright install chromium`)
- No production credentials or real customer, health or payment information

## Install and run locally

```sh
npm ci
cp -n .env.example .env.local
npm run dev
```

Open <http://localhost:3000>. Run the commands from the repository root in a POSIX shell. `cp -n` leaves an existing `.env.local` untouched. On other platforms copy the example only if the destination is absent. Use fictional local values and a clean shell.

`.env.example` sets `WEB_PREVIEW_MODE=true`, so the preview needs no running API, identity service or PostgreSQL database. In preview mode `/account` shows the fictional portal placeholder and accessible component preview, and `/admin`, `/staff` and `/trainer` show their placeholder content.

### Local OIDC and account fixtures

To exercise real sign-in and the account API locally without Railway or hosted secrets, use the disposable local fixtures:

1. Copy `.env.example` to `.env.local` and set `WEB_PREVIEW_MODE=false`. Keep the example origins, client ID, secret, session key, callbacks and `SESSION_DATABASE_URL`.
2. Start the fixtures in one terminal:

   ```sh
   npm run fixtures:local
   ```

   The script starts a disposable `postgres:18.6-bookworm` container on `127.0.0.1:55432`, creates the `gym_one_sessions` database, `gym_web` runtime role, `web` schema and grants, and starts the fictional identity service on `http://127.0.0.1:5101` and API on `http://127.0.0.1:5100`. It prints the seeded fictional credentials and stops all three services, removing the container, when you press Ctrl+C.
3. Start the web app in a second terminal:

   ```sh
   npm run dev
   ```

4. Open <http://localhost:3000/account>, choose **Sign in**, and use the seeded fictional customer:
   - Username/subject: `fictional-foundation-user`
   - Password: `fictional-local-password`
   - Registered redirect URI: `http://localhost:3000/oidc/callback`
   - Registered post-logout redirect URI: `http://localhost:3000/signed-out`

The API fixture returns the opaque account ID `01a27100-0000-7000-8000-000000000001` only after validating the server-side bearer token against the local identity service's JWKS. Its fixture-only `__fixture/mode` route lets local tests request denial, transport failure and unauthenticated responses. The identity fixture validates the exact redirect URI, client secret, PKCE S256 verifier, state, nonce and rotating refresh tokens. All values are fictional. Never point these settings at real accounts or production data.

The automated suites start their own isolated fixtures on random ports and remove their container afterwards; they do not need `npm run fixtures:local` running.

## Required configuration

The server validates configuration when it starts. Missing or invalid values stop startup with an error that names the affected variables but does not print their values. Copy `.env.example` to `.env.local` for local work and replace the values with protected staging settings when a deployment is configured.

| Variable | Purpose |
| --- | --- |
| `API_ORIGIN` | Origin of the shared API; must be an `http` or `https` origin URL |
| `OIDC_ISSUER` | Issuer URL of the OIDC identity service; local fixtures use `http://127.0.0.1:5101` |
| `OIDC_CLIENT_ID` | Web OIDC client identifier (local fixture: `gym-web`) |
| `OIDC_REDIRECT_URI` | Exact registered browser callback URL ending in `/oidc/callback` |
| `OIDC_POST_LOGOUT_REDIRECT_URI` | Exact registered post-logout callback URL ending in `/signed-out` on the same origin |
| `OIDC_CLIENT_SECRET` | Server-side client secret; keep it restricted to the web server |
| `SESSION_KEY` | Server session encryption key; at least 32 characters and kept outside PostgreSQL |
| `SESSION_DATABASE_URL` | PostgreSQL connection URL for the separate `gym_one_sessions` database and web runtime role |
| `WEB_PREVIEW_MODE` | `true` for the unconfigured fictional preview; `false` for the OIDC/account/session path. Defaults to `false` when absent |

`OIDC_REDIRECT_URI` and `OIDC_POST_LOGOUT_REDIRECT_URI` must share the same origin. Configure only the exact origins in server settings; never accept a return path, API target, proxy destination or bearer token from a browser request. Keep secrets server-side and out of `NEXT_PUBLIC_` variables.

[next.config.ts](next.config.ts) calls the [server configuration parser](src/config/env.ts) and adds `Cache-Control: no-store` and `Referrer-Policy: same-origin` to the account, portal, signed-out, auth and OIDC routes. A successful configuration check confirms the shape of the settings only. It says nothing about service availability, client registration or session security. See the [browser session decision](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/blob/main/architecture-decisions/0016-browser-sessions.md) for the intended sign-in boundary.

### Test environment status

The local fixtures verify the browser, BFF, API client and PostgreSQL session store without hosted infrastructure. Web #5 provides the `Web quality` and `Web Test deployment` workflows, production `Dockerfile`, hosted Playwright checks and rollback runbook in [`.github/WEB_TEST_DEPLOYMENT.md`](.github/WEB_TEST_DEPLOYMENT.md). A live Test check against the Railway HTTPS origin, API #11 identity/API/database provisioning, GHCR image pull and protected GitHub `test` environment remains **unverified** until those external prerequisites exist. Do not report mocked, local fixture or workflow-only results as live Test evidence.

## Approved contract and generated client

The OpenAPI client is generated from the approved docs contract pinned at commit `3df17fe32503405dbd25476b939d71742e11cf6c`:

- [`openapi.rev`](openapi.rev) records that full docs commit.
- [`openapi.json`](openapi.json) is the exact contract snapshot from that revision.
- [`src/api/generated/account.ts`](src/api/generated/account.ts) is the generated typed Fetch client for `getCurrentAccount`.
- [`orval.config.ts`](orval.config.ts) configures Orval 8.56.0 with the custom [`src/api/mutator.ts`](src/api/mutator.ts) mutator.

Regenerate and check for contract drift with:

```sh
npm run api:generate
npm run verify:client
```

`npm run verify:client` runs `orval --outdated` and fails if the recorded contract and generated output differ. Do not edit generated files by hand. Update `openapi.rev` and `openapi.json` from a newly approved docs contract revision before regenerating.

The mutator imports `server-only`, allows only the fixed `/api/v1/account` `GET` operation, ignores caller-supplied destinations, sends the server-held bearer token over the configured API origin, sets `cache: "no-store"`, rejects redirects and applies a 10 second timeout. The account client validates the exact 200 body, 401 `AUTHENTICATION_REQUIRED`, 403 `ACCOUNT_ACCESS_DENIED` and safe trace reference before any UI state is rendered. No account selector exists.

## Session store and rollback

`gym_one_sessions` is owned by the web application. The schema lives in [`db/session-store`](db/session-store/README.md):

- `web.sessions` stores SHA-256 hashes of opaque 256-bit cookie identifiers and AES-256-GCM encrypted session payloads (`issuer`, `subject`, access/refresh/ID tokens, access-token expiry and CSRF token). It never stores raw cookie identifiers, tokens, PKCE verifiers or nonces in plaintext.
- `web.auth_transactions` stores encrypted, single-use OIDC transaction payloads (`nonce`, PKCE verifier, allowlisted return path) keyed by the SHA-256 hash of state and bound to the hash of the browser transaction cookie.

Apply and roll back the schema with a temporary migration connection, never the runtime role:

```sh
SESSION_MIGRATION_DATABASE_URL="postgresql://..." npm run db:session:apply
SESSION_MIGRATION_DATABASE_URL="postgresql://..." npm run db:session:rollback
```

The rollback script removes the `web` schema and all session and transaction rows. It is destructive and requires owner approval; take a backup or confirm that discarding sessions is acceptable before running it. Database operators grant the web runtime role only usage on schema `web` and `SELECT, INSERT, UPDATE, DELETE` on its tables; no schema ownership, DDL or access to other databases. API #11 provisions the hosted database and web-only role. Local fixtures reproduce the same grants in a disposable container.

Customer sessions enforce a 30-day inactivity limit and a 90-day absolute limit. Expired or tampered rows are rejected and deleted on access, and expired rows are purged on session creation, rotation and access. Refresh is serialised per session with a PostgreSQL row lock (`SELECT ... FOR UPDATE`), so concurrent requests use one rotating refresh token. The refresh call holds that row lock and a pooled database connection during the identity provider request (bounded by the `openid-client` timeout), so an identity outage can temporarily occupy part of the small session pool. Sign-in rotates the session identifier and deletes the previous row. Auth transactions expire after 10 minutes and are consumed once, even if the code exchange fails.

## Browser and server boundary

- Browser cookies: `gym_session` is an opaque random value, host-only (no `Domain`), `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, with a 90-day maximum age. `gym_oidc_tx` is an opaque random transaction binder scoped to `Path=/oidc/callback`, `HttpOnly`, `Secure`, `SameSite=Lax` and 10 minutes. No token, client secret, database URL or session plaintext is sent to the browser or placed in local/session storage or page URLs.
- `/auth/sign-in` creates the state, nonce, PKCE S256 verifier and browser transaction row, then redirects to the validated issuer with the exact registered callback.
- `/oidc/callback` accepts only the configured origin and `/oidc/callback` path with a consistent `Host`/forwarded-host value, consumes the single-use transaction, validates the issuer, state, nonce, audience and PKCE code exchange, then rotates the server session. Rejected callbacks clear only the pending `gym_oidc_tx` transaction cookie and leave any existing valid session untouched.
- `/auth/sign-out` is a `POST` that requires the trusted `Origin` header and constant-time CSRF proof, revokes the refresh token, deletes the server session, clears cookies and redirects to the identity provider's end-session endpoint. Revocation, server-session removal and identity-provider sign-out are tracked separately: any unconfirmed step is named on `/signed-out` (propagated through the standard end-session `state` value) rather than claiming success. If the session store cannot be read, local cookies are still cleared and all three unconfirmed steps are reported.
- `/auth/clear-session` is reached only through same-origin redirects (`Sec-Fetch-Site: same-origin`), clears local cookies and redirects to a safe allowlisted portal path with a sign-in reason. Signed-out, denied, retry, session-unavailable and unconfirmed-sign-out states use shared accessible status/alert controls.
- All server modules under `src/server` and the API mutator import `server-only`. `npm run verify:client-bundle` checks the production client chunks for server-only identifiers and secret values after a build.

## Production build

```sh
npm run build
npm run verify:client-bundle
```

Provide the environment variables through `.env.local` or the process environment before building and starting. The production build uses the same required configuration validation. Private routes (`/account`, `/admin`, `/staff`, `/trainer`, `/signed-out`, auth and OIDC routes) are server-rendered on demand and marked `no-store`; they are not statically generated or shared-cached. Run `npm run start` after building for a local production serve; with `output: "standalone"` Next.js prints a warning, while the container runs `node server.js` from `.next/standalone` directly.

## CI, container and Test deployment

Web #5 adds reproducible GitHub Actions quality and security checks, a pinned multi-stage production `Dockerfile` using Next.js `standalone` output and a non-root runtime user, a restrictive `.dockerignore`, immutable SHA-tagged GHCR image publication, a protected Railway **Test** `web` deployment path, hosted Playwright checks and a rollback runbook. See [`.github/WEB_TEST_DEPLOYMENT.md`](.github/WEB_TEST_DEPLOYMENT.md) for the exact local commands, pinned Gitleaks `v8.30.1` and Trivy `v0.77.0` scans, `npm audit --audit-level=high`, workflow permissions, protected environment settings, evidence fields and rollback stop conditions.

```sh
docker build --tag gym-one-fitness-web:local .
docker run --rm --entrypoint sh gym-one-fitness-web:local -c \
  'test ! -e /app/.env && test ! -e /app/.env.local && test ! -e /app/.env.example'
```

Build-time validation uses only the fictional placeholders from `.env.example` in the builder stage; runtime values come from protected Railway service settings and are never baked into the image, build arguments, browser output or logs. The `Web Test deployment` workflow fails closed unless branch `test` is protected and environment `test` has required reviewer and branch-policy protection. API #11 Test infrastructure, the Railway `web` image-pull configuration and web repository environment protections are still external prerequisites; live deployment and hosted results remain blocked/unverified until those exist.

## Shared design and accessibility

The proposed foundation tokens from [docs #5](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/issues/5) are copied to `src/ui/tokens.json` from `design/tokens.json` and mapped to CSS variables in `src/app/globals.css`. The palette follows the system light/dark appearance; type, spacing, 48px interaction targets and the 3px focus ring with a 3px offset use the shared token names. Brand approval and docs #5 remain open.

Reusable components in `src/components` implement the foundation behaviour:

- `PortalNavigation` shows the current destination with `aria-current="page"`, a check icon and a bold label, and wraps on narrow screens.
- `SkipLink` and `RouteFocusManager` provide a skip link to `#main-content`, move focus to the destination heading after client-side navigation, restore focus to the originating portal trigger when returning to the directory, survive full-load 404 returns, and leave initial page focus alone. Programmatically focused headings and results show the focus ring.
- `Button` exposes visible labels, 48px minimum targets and busy/disabled states. Busy controls keep keyboard focus, mark `aria-disabled`/`aria-busy`, show a non-colour busy indicator and block repeat activation; native `disabled` is reserved for explicitly disabled controls.
- `TextField` keeps labels above inputs, links hints and errors with `aria-describedby`, exposes `aria-invalid` and announces validation errors with `role="alert"`.
- `StatusMessage` announces loading, success and error states politely or assertively, hides decorative icons without marking the live region busy, and supports an accessible retry action. Account loading, signed-in, signed-out, denied, retry and session-unavailable states reuse it.
- `AccessibilityPreview` on `/account` (preview mode) contains only fictional data and local client-side validation using React Hook Form and Zod. It never calls the API or stores input.

### Keyboard walkthrough

Start at `/` in a fresh tab. Use Tab and Shift+Tab to move, Enter to follow links and Space or Enter to activate buttons. Keep the focus indicator visible throughout.

| Action | Expected result |
| --- | --- |
| Press Tab, then Enter on **Skip to main content**. | Focus moves to the main region. The next Tab reaches **Open Customer account**. |
| Open the account. | In preview mode the URL ends in `/account`, focus moves to **Customer account** and the navigation marks the current page. In real mode a signed-out request shows **You’re signed out** with a **Sign in** action. |
| Activate **Preview sign-in** with an empty field (preview mode). Repeat with `not-an-email`. | Focus returns to **Email address**. The error changes from “Enter your email address” to “Enter a valid email address”. The invalid text remains editable. |
| Enter `member@example.test` and submit (preview mode). | **Preview complete** explains that no sign-in request was sent. The separate retry example still shows its own error. |
| Activate **Try again** in the retry example (preview mode). | The button disappears and **Preview loaded** receives focus. Neither example creates a session or writes to the API. |
| Follow **Back to portal directory**. Repeat the journey using browser Back. | Focus returns to the original directory link. For an unknown path such as `/missing`, use the link on **Page not found** to recover. |
| In real mode, follow **Sign in** and complete the local fictional sign-in. | `/account` shows only **Account loaded** and the opaque account ID, with a keyboard-reachable **Sign out** button. Error and denied states announce through `role="alert"`; loading and signed-out states use `role="status"`. |

Repeat in both colour schemes. At a 320 CSS pixel viewport, enlarge the text to 200% and check for clipped labels, obscured focus or sideways scrolling. Also test browser zoom and listen with a screen reader. Record the browser, assistive technology, settings, focus order and actual announcements. The [Playwright tests](tests/e2e/portal-smoke.spec.ts) change the root font size, inspect the page and measure targets; the [account integration tests](tests/e2e-integration/account-flow.spec.ts) check real-mode focusable actions, alerts, no-store headers and private-state clearing. Speech and full browser zoom need separate manual observations.

## Checks

| Command | Purpose |
| --- | --- |
| `npm run format:check` | Checks LF line endings, final newline, trailing whitespace and leading tab indentation across repository text files (binary files skipped; excludes exact contract snapshot, lockfile and generated client) |
| `npm run lint` | ESLint with the Next.js Core Web Vitals and TypeScript rules |
| `npm run typecheck` | TypeScript check without emitting files |
| `npm test` | Vitest token/contrast, component, configuration, crypto, OIDC, client and boundary tests with React Testing Library |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:e2e` | Playwright preview-mode keyboard, focus, responsive, theme, form and route smoke tests |
| `npm run test:e2e:hosted` | Protected hosted Playwright checks using `WEB_TEST_BASE_URL`, `WEB_TEST_USERNAME` and the `WEB_TEST_PASSWORD` secret; never run against local fixtures as live evidence |
| `npm run check` | Lint, typecheck and unit tests |
| `npm run test:integration` | Disposable PostgreSQL and fixture identity/API tests for schema, expiry, grants, rotation, encryption and concurrent refresh |
| `npm run test:e2e:integration` | Real-mode Playwright browser tests against isolated local PostgreSQL, identity and API fixtures |
| `npm run build` | Production build (use `WEB_PREVIEW_MODE=false` to verify the real-mode routes) |
| `npm run verify:client-bundle` | Scans production client chunks for server-only identifiers and configured secrets |
| `npm run verify:client` | Checks generated account client is up to date with `openapi.json` |
| `npm run api:generate` | Regenerates the account client with Orval |
| `npm run db:session:apply` | Applies the session schema with `SESSION_MIGRATION_DATABASE_URL` |
| `npm run db:session:rollback` | Destructively rolls back the session schema with `SESSION_MIGRATION_DATABASE_URL` |
| `npm run fixtures:local` | Starts disposable local PostgreSQL, identity and API fixtures for manual testing |
| `node --test .github/scripts/check-pr.test.mjs` | Pull request evidence checker tests |

Before the first Playwright run on a new machine, install the browser:

```sh
npx playwright install chromium
npm run test:e2e
```

The integration suites need Docker and pull `postgres:18.6-bookworm` on first use. Run `npm run check`, `npm run test:integration`, `npm run test:e2e`, `npm run test:e2e:integration`, `npm run build` (with `WEB_PREVIEW_MODE=false`) and `npm run verify:client-bundle` separately. The [Vitest unit suite](tests/unit) includes configuration failures, token contrast, components, loading and error states, session crypto, OIDC, request security, server-only boundaries and Web #5 workflow/container control checks. The [Vitest integration suite](tests/integration) and [Playwright integration suite](tests/e2e-integration) use only fictional local fixtures and report no live Test result. `Web quality` runs the clean-checkout CI checks without secrets; hosted deployment and Playwright evidence require the prerequisites in [`.github/WEB_TEST_DEPLOYMENT.md`](.github/WEB_TEST_DEPLOYMENT.md). See the [engineering handoff](.github/ENGINEERING.md) and [repository instructions](AGENTS.md).

## Troubleshooting

| Symptom | Action |
| --- | --- |
| `Invalid server configuration` | Compare only the reported names with the table above. Check URL schemes, callback paths/origins, session key length and PostgreSQL URL. Correct the local settings and restart Next.js. Keep values out of issue reports. |
| `npm run fixtures:local` cannot start PostgreSQL | Confirm Docker is running, port `55432` is free and no old `gym-web-local-postgres` container is using that name. Do not use the fixture passwords outside local work. |
| Sign-in loops or fails locally | Check `WEB_PREVIEW_MODE=false`, that the fixtures are running, and that `OIDC_REDIRECT_URI` and `OIDC_POST_LOGOUT_REDIRECT_URI` exactly match the registered local callbacks. Check `API_ORIGIN` and `OIDC_ISSUER` point at the local fixtures. |
| Playwright runs against the wrong build or cannot start Next.js | Stop your other development server for this checkout. Check that the configured port is free. [Playwright](playwright.config.ts) can reuse an existing server outside CI. Its own server uses `.env.example` with process variables taking precedence. |
| Chromium executable is missing | Run `npx playwright install chromium` from this checkout after `npm ci`. The installed browser must match the locked Playwright version. |
| Production build succeeds but sign-in still shows a preview | Set `WEB_PREVIEW_MODE=false` before building and starting. The preview mode is intentionally preserved for unconfigured local use. |
| Store unavailable or unconfirmed sign-out | This is expected when PostgreSQL cannot be reached or a sign-out write fails. Local cookies and private state are cleared, retry or sign-in is offered, and each unconfirmed step (revocation, session removal or identity sign-out) is named rather than reported as successful. Restore the database and require a fresh sign-in. A separately copied old cookie can still resolve to a surviving server row until expiry or administrator removal; record and handle that residual risk rather than claiming it is revoked. |
| `verify:client-bundle` reports a marker | Run `npm run build` first. If markers remain, inspect the server-only import boundary before shipping; never print or commit secret values from the findings. |
| `Web Test deployment` stops before deployment | Confirm the workflow output names the missing gate: protected `test` branch, environment `test` required reviewer and branch policy, API #11 Test services and runtime settings, `WEB_TEST_BASE_URL`, `RAILWAY_TOKEN` or GHCR image-pull configuration. Do not bypass protection; follow [`.github/WEB_TEST_DEPLOYMENT.md`](.github/WEB_TEST_DEPLOYMENT.md). |

## Project structure

- `.github/workflows/web-quality.yml` — `Web quality` CI jobs, called by Test deployment.
- `.github/workflows/web-test-deployment.yml` — `Web Test deployment` image, protected deploy, rollback and hosted Playwright jobs.
- `.github/WEB_TEST_DEPLOYMENT.md` — local commands, container, security scans, deployment, evidence and rollback guide.
- `.github/scripts` — PR evidence checker, deployment protection preflight and digest deploy helper.
- `Dockerfile` and `.dockerignore` — pinned Node 22 production image and build context exclusions.
- `src/app` — App Router layout, directory page, loading/error/not-found states, four portal layouts and pages, `/auth/*` and `/oidc/callback` route handlers, `/signed-out`.
- `src/components` — shared portal shell, navigation, skip link, focus manager, accessibility preview, account state panels and shadcn/ui-style primitives (`button`, `text-field`, `status-message`).
- `src/server` — server-only OIDC, session crypto, PostgreSQL store, request security, account client wrapper and runtime configuration.
- `src/api` — generated account client and server-only allowlisted mutator.
- `src/config` — required server environment validation.
- `src/lib` — portal route definitions and the `cn` utility.
- `src/ui` — shared design tokens copied from the docs design proposal.
- `db/session-store` — session schema migration, rollback SQL and ownership/grants notes.
- `scripts` — session migration CLI, client bundle check, integration E2E runner and local fixture launcher.
- `tests/unit` — Vitest and React Testing Library tests, including deployment configuration controls.
- `tests/integration` — Vitest fixture tests for PostgreSQL sessions, OIDC/account refresh and API integration.
- `tests/e2e` — Playwright preview-mode keyboard, accessibility, responsive and direct-navigation tests plus hosted portal spec.
- `tests/e2e-integration` — Playwright real-mode browser tests against isolated local fixtures.
- `tests/fixtures` — disposable identity, API and PostgreSQL fixtures and server-only test stub.

## Scope and limitations

Web #4 implements the customer OIDC boundary, generated account client, encrypted PostgreSQL session store, migration/rollback, local fixtures and browser/unit/integration evidence. Web #5 adds reproducible `Web quality` checks, the production image, protected `Web Test deployment` image/digest publication, hosted Playwright configuration, security gates and the deployment/rollback guide. Live Test deployment and hosted browser evidence remain unverified until API #11 supplies hosted Test identity/API/PostgreSQL and runtime settings, Railway `web` image-pull/deploy configuration is confirmed, and the web repository `test` environment protection and secrets are configured. `/account` is the only account-backed route; `/admin`, `/staff` and `/trainer` remain access-controlled placeholders with no staff features. No production deployment, production manifest, DNS or live-site changes are included. Keep all sample content fictional. If logout cannot reach or write the session store, the local browser state is cleared and the unconfirmed step is shown, but a separately copied cookie can still reach the surviving server row until expiry or administrator removal; this residual risk is documented rather than silently treated as revoked. Documentation-only design decisions from docs #5 and manual screen-reader, browser zoom and long-running retry observations remain separate from automated tests.

## Rights and permissions

All rights reserved. See [LICENSE](LICENSE). Commercial use and general
reuse require a separate written agreement with the relevant rights
holder. Third-party components retain their own terms. Public visibility
also remains subject to GitHub's platform terms.
