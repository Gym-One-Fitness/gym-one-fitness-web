# Web quality, container and Test deployment

This guide covers the Web #5 local equivalents, GitHub Actions workflows, Railway **Test** deployment, evidence collection and rollback for the Next.js web application. It creates no Railway service, database, identity client, custom domain or production resource. [API #11](https://github.com/Gym-One-Fitness/gym-one-fitness-api/issues/11) owns Test identity, API, PostgreSQL and the Railway `web` service settings; [Web #4](https://github.com/Gym-One-Fitness/gym-one-fitness-web/issues/4) owns the OIDC BFF, session schema and generated account client.

## Repeatable files

- `.github/workflows/web-quality.yml` — workflow **Web quality** (`verify` and `security` jobs); also reusable from the Test deployment workflow.
- `.github/workflows/web-test-deployment.yml` — workflow **Web Test deployment** (`quality`, `build-image`, `deploy`, `rollback`, `hosted` jobs).
- `.github/scripts/check-test-deployment-protection.sh` — fail-closed check for protected `test`, environment required reviewer and environment branch policy.
- `.github/scripts/deploy-web-test-digest.sh` — pinned-digest Railway deploy/poll helper for the existing `web` service.
- `Dockerfile` and `.dockerignore` — Node `22.21.0` multi-stage production image and restrictive build context.
- `playwright.hosted.config.ts` and `tests/e2e/hosted-portal.spec.ts` — hosted checks, run with `npm run test:e2e:hosted`.
- `tests/unit/deployment-config.test.ts` — regression checks for the static workflow, container and security controls.

## Local checks

Run from the repository root with a clean checkout and Node 22.21.0 / npm 10:

```sh
npm ci
npm run format:check
npm run lint
npm run typecheck
npm test
npm run verify:client
cp .env.example .env.local
WEB_PREVIEW_MODE=false npm run build
npm run verify:client-bundle
npx playwright install --with-deps chromium
npm run test:e2e
npm run test:integration
npm run test:e2e:integration
node --test .github/scripts/check-pr.test.mjs
```

`npm run build` uses only the fictional placeholders copied from `.env.example`; no Test or Production secret is required. The existing local Playwright command ignores `tests/e2e/hosted-portal.spec.ts`; the hosted checks run only with `npm run test:e2e:hosted` against an existing deployment.

### Local container build and checks

```sh
docker build \
  --label "org.opencontainers.image.revision=$(git rev-parse HEAD)" \
  --tag "gym-one-fitness-web:local" .
docker run --rm --entrypoint sh gym-one-fitness-web:local -c \
  'test ! -e /app/.env && test ! -e /app/.env.local && test ! -e /app/.env.example'
```

The image uses the pinned base `node:22.21.0-bookworm-slim` digest, applies Debian security upgrades and removes the bundled `npm`/`corepack`/`yarn` tools and package metadata from the runtime stage, builds Next.js `standalone` output with fictional `.env.example` placeholders in the builder stage only, removes copied environment files from the standalone output, and runs as non-root user `nextjs`. The base image and tool downloads are pinned by digest/version and checksum; Debian security upgrades use the current bookworm repositories, so byte-for-byte image rebuilds may differ. The deployment workflow therefore builds, scans and verifies the runtime env-file exclusion on the same image immediately before pushing it and records its immutable digest for deployment. Runtime configuration is supplied only by the runtime environment. `.dockerignore` excludes Git metadata, GitHub files, local environment files, dependencies, build/test output, logs, keys, certificates and editor/tool metadata; only the tracked fictional `.env.example` is allowed for build-time validation.

### Local security scans

The workflow downloads and checksum-verifies pinned Linux tools. Use the same pinned versions locally (choose the matching platform archive if not Linux):

```sh
npm audit --audit-level=high

GITLEAKS_VERSION=v8.30.1
GITLEAKS_SHA256=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb
curl --fail --silent --show-error --location \
  "https://github.com/gitleaks/gitleaks/releases/download/${GITLEAKS_VERSION}/gitleaks_${GITLEAKS_VERSION#v}_linux_x64.tar.gz" \
  --output /tmp/gitleaks.tar.gz
printf '%s  %s\n' "$GITLEAKS_SHA256" /tmp/gitleaks.tar.gz | sha256sum --check --strict
tar --extract --gzip --file /tmp/gitleaks.tar.gz --directory /tmp gitleaks
rm -rf /tmp/web-gitleaks-source && mkdir -p /tmp/web-gitleaks-source
git ls-files -z --cached --others --exclude-standard \
  | xargs -0 -I{} sh -c 'mkdir -p "/tmp/web-gitleaks-source/$(dirname "$1")" && cp "$1" "/tmp/web-gitleaks-source/$1"' _ {}
/tmp/gitleaks detect --source /tmp/web-gitleaks-source --no-git --redact --verbose --exit-code 1

docker build \
  --label "org.opencontainers.image.source=https://github.com/${GITHUB_REPOSITORY:-Gym-One-Fitness/gym-one-fitness-web}" \
  --label "org.opencontainers.image.revision=$(git rev-parse HEAD)" \
  --tag "web-quality:local" .

TRIVY_VERSION=v0.77.0
TRIVY_SHA256=c9504e6ff8184b91e8e7266c84ad8538f76347f1e5488e07cb083855883cd9a6
curl --fail --silent --show-error --location \
  "https://github.com/aquasecurity/trivy/releases/download/${TRIVY_VERSION}/trivy_${TRIVY_VERSION#v}_Linux-64bit.tar.gz" \
  --output /tmp/trivy.tar.gz
printf '%s  %s\n' "$TRIVY_SHA256" /tmp/trivy.tar.gz | sha256sum --check --strict
tar --extract --gzip --file /tmp/trivy.tar.gz --directory /tmp trivy
/tmp/trivy image --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 --no-progress web-quality:local
```

On macOS, use the matching Gitleaks/Trivy platform archive or a pinned container image; CI uses the verified Linux binaries above. Findings are blocking. Any accepted exception must be recorded on the issue with an owner, remediation decision and expiry; nothing is silently suppressed.

## Web quality workflow

`Web quality` runs on every pull request, on pushes to `dev`, and when called by `Web Test deployment`. It has top-level `contents: read`, no repository secrets, no registry writes, no environment and no `pull_request_target`.

- `verify`: Node `22.21.0`, `npm ci`, formatting check (`npm run format:check` — LF endings, final newline, no extra trailing blank line, no trailing whitespace or leading tab indentation across all non-binary repository text files, excluding the exact `openapi.json` snapshot, lockfile and generated client), lint, typecheck, Vitest, generated-client drift (`npm run verify:client`), production build with fictional `.env.example` placeholders and `WEB_PREVIEW_MODE=false`, client bundle isolation (`npm run verify:client-bundle`), Playwright Chromium installation and `npm run test:e2e`.
- `security`: `npm audit --audit-level=high`; pinned Gitleaks `v8.30.1` with SHA-256 verification and source secret scan; local candidate image build without push; pinned Trivy `v0.77.0` with SHA-256 verification and `--severity HIGH,CRITICAL --ignore-unfixed --exit-code 1` image scan; check that the runtime image contains no `.env`, `.env.local` or `.env.example`.

A generated-client drift or formatting-rule difference (for example trailing whitespace or a missing final newline) fails the corresponding verify step. A failed quality or security step fails the workflow and blocks merge/deployment. Pull requests run untrusted checkout code with read-only contents permission and no deployment credentials.

## Web Test deployment workflow

Triggered by a push to the protected `test` branch after an approved promotion, or manually by an owner for a rollback with a previously verified digest. Top-level permissions are `contents: read`; concurrency is serialised without cancelling an in-progress deployment.

- `quality`: calls `Web quality` on the exact `test` commit; all quality and security gates must pass.
- `build-image`: needs `quality`; alone receives `packages: write` (and `contents: read`). It guards `GITHUB_REF=refs/heads/test`, full 40-character SHA, builds the image with commit labels, runs pinned Trivy image scanning and the runtime env-file exclusion check on that same freshly built image before publication, then pushes only `ghcr.io/gym-one-fitness/gym-one-fitness-web:<full-commit-sha>` (never `latest`), logs out in a trap and emits the immutable `sha256` digest as a job output. Failure at the scan or env-file check prevents publication.
- `deploy`: needs `build-image`, uses GitHub environment `test`, and has only `contents: read`. It first runs `check-test-deployment-protection.sh` against the public GitHub API: branch `test` must be protected; environment `test` must exist with a non-empty `required_reviewers` rule, a `branch_policy` rule, custom branch policies only (not protected-branch wildcard access), and exactly one environment branch policy allowing branch `test` only. Branch protection approval/status-check requirements are not exposed by the public API; the owner must verify them separately before approving the environment. The job then validates image metadata, installs the checksum-verified Railway CLI `v5.91.2`, and runs `deploy-web-test-digest.sh` with the Test-scoped `RAILWAY_TOKEN`: it connects the existing `web` service source to `ghcr.io/gym-one-fitness/gym-one-fitness-web@sha256:<digest>`, polls for a new deployment whose image matches that digest, records the new and previous deployment IDs, then verifies HTTPS `GET /` returns `200` and `/account` returns `200`, `Cache-Control: no-store` and a signed-out page without the fictional account ID. The sanitised job summary records commit, digest, before/after deployment IDs, workflow run URL and Test URL.
- `rollback`: manual `workflow_dispatch` with `rollback_digest` matching `^sha256:[0-9a-f]{64}$`; uses environment `test`, runs the same protection preflight, installs the pinned Railway CLI, redeploys that previous verified digest through `deploy-web-test-digest.sh`, repeats the availability and signed-out checks and records sanitised before/after deployment evidence. It never reverses the session database migration.
- `hosted`: needs successful `deploy` or `rollback`, uses environment `test`, has only `contents: read`, and receives `WEB_TEST_BASE_URL`, `WEB_TEST_USERNAME` and the `WEB_TEST_PASSWORD` secret only for this protected post-deployment job. It runs `npm run test:e2e:hosted` with traces, videos, screenshots and downloads disabled; no report/artefact upload is configured. The spec checks signed-out private routes, real OIDC sign-in with the fictional seeded Customer showing only the account ID and `no-store`, and the same Customer receiving the generic `/admin` denial without privileged content or account IDs.

### Required repository and API #11 settings

These settings are prerequisites for live Test evidence; the workflow fails closed when protection is missing:

- GitHub branch `test` protected (currently configured; owner should also require approval and status checks on the promotion path before live deployment).
- GitHub environment `test` with required reviewer approval and custom deployment branch policy allowing exactly branch `test` only (currently missing in the web repository; an owner must configure it before live deployment).
- Environment/repository variable `WEB_TEST_BASE_URL`: exact HTTPS Test origin from API #11, currently expected as `https://web-test-a6f9e284.up.railway.app`; reconfirm against API #11 before deployment.
- Environment/repository variable `WEB_TEST_USERNAME`: fictional seeded username `fictional-foundation-user` (non-secret).
- Environment secret `WEB_TEST_PASSWORD`: fictional Test seed password supplied securely by API #11.
- Environment secret `RAILWAY_TOKEN`: Test-scoped Railway deployment token.
- API #11 must provide healthy Test identity, API and PostgreSQL services; the `gym_one_sessions` database, `gym_web` role and migration applied; exact OIDC callbacks `/oidc/callback` and `/signed-out` registered on the Test origin; `API_ORIGIN`, `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_REDIRECT_URI`, `OIDC_POST_LOGOUT_REDIRECT_URI`, `OIDC_CLIENT_SECRET`, `SESSION_KEY` and `SESSION_DATABASE_URL` bound at runtime; and the Railway `web` service configured to pull the private GHCR image and deploy without source auto-deploy. Never put runtime secrets in Git, build arguments, image layers, workflow outputs, hosted test env logs or artefacts.

## Evidence and rollback runbook

### Evidence to record on Web #5 and the cross-repository milestone

Record only sanitised values:

- exact reviewed commit SHA and PR/review link;
- workflow run URLs for `Web quality` and `Web Test deployment`;
- image reference and digest (`ghcr.io/gym-one-fitness/gym-one-fitness-web@sha256:...`);
- Railway new and previous deployment IDs, deployment status and Test URL;
- availability result (`HTTPS 200` and signed-out `/account` `no-store`) and hosted Playwright test names/results;
- for a failing/untrusted PR: run URL, failed check name, boolean secret-availability results and unchanged deployment IDs (never secret values);
- security scan versions, results and any exception owner/decision/expiry;
- for rollback: before/after deployment IDs, digest, compatibility decision and repeated availability/account results.

A successful build or local fixture run is not live Test evidence. Current live validation is **blocked/unverified** until API #11 supplies the deployed Test services and the web repository `test` environment protection, Railway image-pull settings and secrets are confirmed.

### Failure containment and rollback

1. Stop promotion; do not bypass the failed check or protection. If the deployed candidate fails availability or hosted checks, keep affected clients closed and preserve redacted logs.
2. Confirm the previous verified image digest and test branch/application schema compatibility. Session rows may survive; never reverse `gym_one_sessions` migrations to force a downgrade. If compatibility is unknown or the previous image cannot read current session data/configuration, stop and request an owner decision.
3. Trigger **Web Test deployment** manually on branch `test` with `rollback_digest` set to the previous verified digest. Complete owner approval for the protected `test` environment. The `rollback` job redeploys the digest through the same protected path, checks `/` and signed-out `/account`, and records before/after IDs.
4. Run the `hosted` job checks and record results. If rollback health or hosted checks fail, stay stopped and escalate; do not report recovery.
5. For a workflow/container regression, revert the workflow or container change through a reviewed PR to `dev`, promote to `test` through the normal protected path, and redeploy only compatible verified artefacts. Revoke and replace any credential suspected of exposure. Never touch Production, DNS, the public website or unrelated Railway services to recover Test.
