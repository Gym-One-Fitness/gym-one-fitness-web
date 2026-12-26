import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

async function sourceFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await sourceFiles(path)));
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(path);
  }
  return files;
}

describe("server-only security boundary", () => {
  it("marks every server module as server-only and keeps server imports out of client components", async () => {
    const serverFiles = await sourceFiles("src/server");
    expect(serverFiles.length).toBeGreaterThan(0);
    for (const file of serverFiles) {
      const source = await readFile(file, "utf8");
      expect(source, `${file} must import server-only`).toMatch(/import "server-only";/);
      expect(source, `${file} must not be a client module`).not.toMatch(/^"use client";/m);
    }

    const mutator = await readFile("src/api/mutator.ts", "utf8");
    expect(mutator).toMatch(/import "server-only";/);

    const generated = await readFile("src/api/generated/account.ts", "utf8");
    expect(generated).toContain("from '../mutator'");

    const sourceFilesToCheck = await sourceFiles("src");
    for (const file of sourceFilesToCheck) {
      const source = await readFile(file, "utf8");
      if (!/^"use client";/.test(source.trimStart())) continue;
      expect(source, `${file} is a client module and cannot import server-only code`).not.toMatch(
        /from ["'](@\/server\/|@\/api\/)/,
      );
    }
  });
});
