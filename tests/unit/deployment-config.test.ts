import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(path, "utf8");
}

function runProtectionPreflight(fixtures: {
  branch?: unknown;
  environment?: unknown;
  policies?: unknown;
}) {
  const directory = mkdtempSync(join(tmpdir(), "web-protection-"));
  try {
    const fixtureDirectory = join(directory, "fixtures");
    mkdirSync(fixtureDirectory);
    writeFileSync(join(fixtureDirectory, "branch.json"), JSON.stringify(fixtures.branch ?? {}));
    writeFileSync(join(fixtureDirectory, "environment.json"), JSON.stringify(fixtures.environment ?? {}));
    writeFileSync(join(fixtureDirectory, "policies.json"), JSON.stringify(fixtures.policies ?? {}));
    const curlPath = join(directory, "curl");
    writeFileSync(
      curlPath,
      [
        "#!/usr/bin/env bash",
        "set -euo pipefail",
        'url=""',
        'for arg in "$@"; do case "$arg" in http://*|https://*) url="$arg";; esac; done',
        'case "$url" in',
        '  */branches/test) cat "$FIXTURE_DIR/branch.json" ;;',
        '  */environments/test/deployment-branch-policies) cat "$FIXTURE_DIR/policies.json" ;;',
        '  */environments/test) cat "$FIXTURE_DIR/environment.json" ;;',
        '  *) exit 22 ;;',
        "esac",
        "",
      ].join("\n"),
    );
    chmodSync(curlPath, 0o755);
    return spawnSync("bash", [".github/scripts/check-test-deployment-protection.sh"], {
      env: {
        ...process.env,
        PATH: `${directory}:${process.env.PATH ?? ""}`,
        FIXTURE_DIR: fixtureDirectory,
        GITHUB_REPOSITORY: "Gym-One-Fitness/gym-one-fitness-web",
        GITHUB_REF: "refs/heads/test",
      },
      encoding: "utf8",
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const protectedBranch = { protected: true };
const protectedEnvironment = {
  protection_rules: [
    { type: "branch_policy" },
    {
      type: "required_reviewers",
      reviewers: [{ type: "User", reviewer: { login: "FahmidulHaque97" } }],
    },
  ],
  deployment_branch_policy: { custom_branch_policies: true, protected_branches: false },
};
const testOnlyPolicies = {
  total_count: 1,
  branch_policies: [{ type: "branch", name: "test" }],
};

describe("Web #5 CI and container controls", () => {
  it("pins the production image, runs as non-root and excludes local secrets from the build context", () => {
    const dockerfile = source("Dockerfile");
    expect(dockerfile).toMatch(/FROM node:22\.21\.0-bookworm-slim@sha256:[0-9a-f]{64} AS deps/);
    expect(dockerfile).toMatch(/FROM node:22\.21\.0-bookworm-slim@sha256:[0-9a-f]{64} AS runner/);
    expect(dockerfile).toContain("npm ci --include=optional");
    expect(dockerfile).toContain("npm run build");
    expect(dockerfile).toContain("USER nextjs");
    expect(dockerfile).toContain("apt-get upgrade --yes --no-install-recommends");
    expect(dockerfile).toContain("rm -rf /usr/local/lib/node_modules/npm");
    expect(dockerfile).toContain("/usr/local/bin/yarn");
    expect(dockerfile).not.toMatch(/SESSION_KEY|OIDC_CLIENT_SECRET|RAILWAY_TOKEN|:latest|^# syntax=/m);

    const dockerignore = source(".dockerignore");
    for (const pattern of [
      ".git",
      ".github",
      ".next",
      "node_modules",
      ".env",
      ".env.*",
      "!.env.example",
      "*.pem",
      "*.key",
      "*.pfx",
      "*.crt",
      ".npmrc",
      ".netrc",
      ".ssh",
      ".aws",
    ]) {
      expect(dockerignore.split(/\r?\n/)).toContain(pattern);
    }
    expect(dockerignore).not.toContain("!.env.local");

    const nextConfig = source("next.config.ts");
    expect(nextConfig).toContain('output: "standalone"');
  });

  it("defines the read-only Web quality workflow with pinned tools and all required checks", () => {
    const workflow = source(".github/workflows/web-quality.yml");
    expect(workflow).toContain("name: Web quality");
    expect(workflow).toContain("workflow_call:");
    expect(workflow).toContain("pull_request:");
    expect(workflow).toContain("permissions:\n  contents: read");
    expect(workflow).not.toContain("pull_request_target");
    expect(workflow).not.toContain("secrets.");
    expect(workflow).not.toContain("packages: write");
    expect(workflow).toContain("actions/checkout@fbc6f3992d24b796d5a048ff273f7fcc4a7b6c09");
    expect(workflow).toContain("actions/setup-node@a0853c24544627f65ddf259abe73b1d18a591444");
    expect(workflow).toContain('node-version: "22.21.0"');
    for (const command of [
      "npm ci",
      "npm run format:check",
      "npm run lint",
      "npm run typecheck",
      "npm test",
      "npm run verify:client",
      "npm run build",
      "npm run verify:client-bundle",
      "npm run test:e2e",
      "npm audit --audit-level=high",
    ]) {
      expect(workflow).toContain(command);
    }
    expect(workflow).toContain("GITLEAKS_VERSION: v8.30.1");
    expect(workflow).toContain(
      "GITLEAKS_SHA256: 551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb",
    );
    expect(workflow).toContain("--redact --verbose --exit-code 1");
    expect(workflow).toContain("TRIVY_VERSION: v0.77.0");
    expect(workflow).toContain("TRIVY_SHA256: c9504e6ff8184b91e8e7266c84ad8538f76347f1e5488e07cb083855883cd9a6");
    expect(workflow).toContain("--severity HIGH,CRITICAL");
    expect(workflow).toContain("--ignore-unfixed");
    expect(workflow).toContain("--exit-code 1");
  });

  it("defines the protected Test deployment workflow with immutable SHA image, same-image scan and separated jobs", () => {
    const workflow = source(".github/workflows/web-test-deployment.yml");
    expect(workflow).toContain("name: Web Test deployment");
    expect(workflow).toContain("branches: [test]");
    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).toContain("rollback_digest:");
    expect(workflow).toContain("uses: ./.github/workflows/web-quality.yml");
    expect(workflow).not.toContain("pull_request_target");
    expect(workflow).not.toContain(":latest");
    expect(workflow).toMatch(/docker push "\$IMAGE"/);
    expect(workflow).toContain('image="${REGISTRY}/${repository}:${GITHUB_SHA}"');
    expect(workflow).toContain("packages: write");
    expect(workflow).toContain("environment: test");
    expect(workflow).toContain("RAILWAY_TOKEN: ${{ secrets.RAILWAY_TOKEN }}");
    expect(workflow).toContain("WEB_TEST_PASSWORD: ${{ secrets.WEB_TEST_PASSWORD }}");
    expect(workflow).toContain("npm run test:e2e:hosted");
    expect(workflow).toContain("deploy-web-test-digest.sh");
    expect(workflow).toContain("check-test-deployment-protection.sh");
    expect(workflow).toContain("inputs.rollback_digest");
    expect(workflow).toContain("sha256:[0-9a-f]{64}");
    expect(workflow).not.toMatch(/permissions:\s*\n\s*contents: write/);

    const scanIndex = workflow.indexOf("Scan the same image before publication");
    const pushIndex = workflow.indexOf('docker push "$IMAGE"');
    expect(scanIndex).toBeGreaterThan(0);
    expect(pushIndex).toBeGreaterThan(scanIndex);
  });

  it("keeps hosted Playwright configuration private, redacted and the local suite excluded", () => {
    const hostedConfig = source("playwright.hosted.config.ts");
    expect(hostedConfig).toContain("WEB_TEST_BASE_URL");
    expect(hostedConfig).toContain('testMatch: "hosted-portal.spec.ts"');
    expect(hostedConfig).not.toContain("webServer");
    expect(hostedConfig).toContain('trace: "off"');
    expect(hostedConfig).toContain('video: "off"');
    expect(hostedConfig).toContain('screenshot: "off"');

    const localConfig = source("playwright.config.ts");
    expect(localConfig).toContain('testIgnore: ["**/hosted-portal.spec.ts"]');

    const spec = source("tests/e2e/hosted-portal.spec.ts");
    expect(spec).toContain('const expectedAccountId = "01a27100-0000-7000-8000-000000000001"');
    expect(spec).toContain("WEB_TEST_USERNAME");
    expect(spec).toContain("WEB_TEST_PASSWORD");
    expect(spec).toContain('page.goto("/admin")');
    expect(spec).toContain("You’re signed out");
    expect(spec).toContain("no-store");
    expect(spec).not.toContain("expect(html).not.toContain(session");
    expect(spec).not.toContain("expect(cookies.find");
    expect(spec).not.toContain("expect(browserState.cookie).toBe");

    const integrationSpec = source("tests/e2e-integration/account-flow.spec.ts");
    expect(integrationSpec).toContain("process.env.OIDC_CLIENT_SECRET");
    expect(integrationSpec).toContain("process.env.SESSION_KEY");
    expect(integrationSpec).not.toContain("fictional-e2e-oidc-secret");
    expect(integrationSpec).not.toContain("fictional-e2e-session-key");

    const manifest = JSON.parse(source("package.json")) as { scripts: Record<string, string> };
    expect(manifest.scripts["test:e2e:hosted"]).toBe(
      "playwright test --config playwright.hosted.config.ts",
    );
    expect(manifest.scripts["format:check"]).toBe("node scripts/check-format.mjs");
    expect(spawnSync("node", ["scripts/check-format.mjs"], { encoding: "utf8" }).status).toBe(0);
  });

  it("fails closed in helper scripts for wrong branch, invalid digest and unprotected environments", () => {
    for (const script of [
      ".github/scripts/check-test-deployment-protection.sh",
      ".github/scripts/deploy-web-test-digest.sh",
    ]) {
      expect(statSync(script).mode & 0o111).toBeGreaterThan(0);
      expect(spawnSync("bash", ["-n", script]).status).toBe(0);
    }

    const wrongBranch = spawnSync("bash", [".github/scripts/check-test-deployment-protection.sh"], {
      env: {
        ...process.env,
        GITHUB_REPOSITORY: "Gym-One-Fitness/gym-one-fitness-web",
        GITHUB_REF: "refs/heads/dev",
      },
      encoding: "utf8",
    });
    expect(wrongBranch.status).toBe(1);
    expect(wrongBranch.stderr).toContain("refs/heads/test");

    const invalidDigest = spawnSync("bash", [".github/scripts/deploy-web-test-digest.sh"], {
      env: {
        ...process.env,
        GITHUB_REPOSITORY: "Gym-One-Fitness/gym-one-fitness-web",
        IMAGE_DIGEST: "latest",
        RAILWAY_TOKEN: "fictional-placeholder",
      },
      encoding: "utf8",
    });
    expect(invalidDigest.status).toBe(1);
    expect(invalidDigest.stderr).toContain("full sha256");

    const valid = runProtectionPreflight({
      branch: protectedBranch,
      environment: protectedEnvironment,
      policies: testOnlyPolicies,
    });
    expect(valid.status).toBe(0);
    expect(valid.stdout).toContain("verified");

    const broaderPolicies = runProtectionPreflight({
      branch: protectedBranch,
      environment: protectedEnvironment,
      policies: {
        total_count: 3,
        branch_policies: [
          { type: "branch", name: "test" },
          { type: "branch", name: "main" },
          { type: "branch", name: "*" },
        ],
      },
    });
    expect(broaderPolicies.status).toBe(1);
    expect(broaderPolicies.stderr).toContain("branch test only");

    const protectedBranchesWildcard = runProtectionPreflight({
      branch: protectedBranch,
      environment: {
        ...protectedEnvironment,
        deployment_branch_policy: { custom_branch_policies: false, protected_branches: true },
      },
      policies: testOnlyPolicies,
    });
    expect(protectedBranchesWildcard.status).toBe(1);
    expect(protectedBranchesWildcard.stderr).toContain("custom branch policies");

    const missingReviewer = runProtectionPreflight({
      branch: protectedBranch,
      environment: {
        ...protectedEnvironment,
        protection_rules: [{ type: "branch_policy" }, { type: "required_reviewers", reviewers: [] }],
      },
      policies: testOnlyPolicies,
    });
    expect(missingReviewer.status).toBe(1);
    expect(missingReviewer.stderr).toContain("required reviewer");

    const unprotectedBranch = runProtectionPreflight({
      branch: { protected: false },
      environment: protectedEnvironment,
      policies: testOnlyPolicies,
    });
    expect(unprotectedBranch.status).toBe(1);
    expect(unprotectedBranch.stderr).toContain("must be protected");
  }, 20_000);
});
