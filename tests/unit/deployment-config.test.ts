import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(path, "utf8");
}

describe("Web #5 CI and container controls", () => {
  it("pins the production image, runs as non-root and excludes local secrets from the build context", () => {
    const dockerfile = source("Dockerfile");
    expect(dockerfile).toMatch(/FROM node:22\.21\.0-bookworm-slim@sha256:[0-9a-f]{64} AS deps/);
    expect(dockerfile).toMatch(/FROM node:22\.21\.0-bookworm-slim@sha256:[0-9a-f]{64} AS runner/);
    expect(dockerfile).toContain("npm ci");
    expect(dockerfile).toContain("npm run build");
    expect(dockerfile).toContain("USER nextjs");
    expect(dockerfile).toContain("apt-get upgrade --yes --no-install-recommends");
    expect(dockerfile).toContain("rm -rf /usr/local/lib/node_modules/npm");
    expect(dockerfile).not.toMatch(/SESSION_KEY|OIDC_CLIENT_SECRET|RAILWAY_TOKEN|latest/i);

    const dockerignore = source(".dockerignore");
    for (const pattern of [".git", ".github", ".next", "node_modules", ".env", ".env.*", "!.env.example", "*.pem", "*.key"]) {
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
    expect(workflow).toContain("GITLEAKS_SHA256: 551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb");
    expect(workflow).toContain("--redact --verbose --exit-code 1");
    expect(workflow).toContain("TRIVY_VERSION: v0.77.0");
    expect(workflow).toContain("TRIVY_SHA256: c9504e6ff8184b91e8e7266c84ad8538f76347f1e5488e07cb083855883cd9a6");
    expect(workflow).toContain("--severity HIGH,CRITICAL");
    expect(workflow).toContain("--ignore-unfixed");
    expect(workflow).toContain("--exit-code 1");
  });

  it("defines the protected Test deployment workflow with immutable SHA image and separated jobs", () => {
    const workflow = source(".github/workflows/web-test-deployment.yml");
    expect(workflow).toContain("name: Web Test deployment");
    expect(workflow).toContain("branches: [test]");
    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).toContain("rollback_digest:");
    expect(workflow).toContain("uses: ./.github/workflows/web-quality.yml");
    expect(workflow).not.toContain("pull_request_target");
    expect(workflow).not.toContain(":latest");
    expect(workflow).toMatch(/docker push "\$image"/);
    expect(workflow).toContain("image=\"${REGISTRY}/${repository}:${GITHUB_SHA}\"");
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
  });

  it("keeps hosted Playwright configuration private and the local suite excluded", () => {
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

    const manifest = JSON.parse(source("package.json")) as { scripts: Record<string, string> };
    expect(manifest.scripts["test:e2e:hosted"]).toBe(
      "playwright test --config playwright.hosted.config.ts",
    );
  });

  it("fails closed in helper scripts when the branch or digest is not approved", () => {
    for (const script of [
      ".github/scripts/check-test-deployment-protection.sh",
      ".github/scripts/deploy-web-test-digest.sh",
    ]) {
      expect(statSync(script).mode & 0o111).toBeGreaterThan(0);
      expect(spawnSync("bash", ["-n", script]).status).toBe(0);
    }

    const wrongBranch = spawnSync("bash", [".github/scripts/check-test-deployment-protection.sh"], {
      env: { ...process.env, GITHUB_REPOSITORY: "Gym-One-Fitness/gym-one-fitness-web", GITHUB_REF: "refs/heads/dev" },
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
  });
});
