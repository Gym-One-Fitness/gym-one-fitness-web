import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("documented runtime and dependency compatibility", () => {
  it("pins the approved security and OIDC dependencies and declares the supported Node runtime", async () => {
    const manifest = JSON.parse(await readFile("package.json", "utf8")) as {
      engines?: { node?: string };
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(manifest.engines?.node).toBe(">=22.13");
    expect(manifest.dependencies.next).toBe("16.5.3");
    expect(manifest.dependencies["openid-client"]).toBe("6.9.1");
    expect(manifest.dependencies.jose).toBe("6.3.1");
    expect(manifest.dependencies.pg).toBe("8.23.1");
    expect(manifest.dependencies["server-only"]).toBe("0.0.1");
    expect(manifest.devDependencies.orval).toBe("8.56.0");
    expect(Number(process.versions.node.split(".")[0])).toBeGreaterThanOrEqual(22);
  });
});
